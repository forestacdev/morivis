<script lang="ts">
	import { onMount } from 'svelte';
	import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
	import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js';
	import { TrackballControls } from 'three/examples/jsm/controls/TrackballControls.js';

	import { openVectorModelView } from '$routes/map/utils/vector3d/model-view';
	import { isVector3DEntry } from '$routes/map/utils/three/model-view-entry';
	import type { ModelViewEntry } from '$routes/map/data/types/model';
	import {
		threeJsManager,
		type PickedModelFeature,
		type ModelViewSession
	} from '$routes/map/utils/three/layer-manager';
	import { closeModelView, type ModelViewCamera } from '$routes/stores';

	interface Props {
		entries: ModelViewEntry[];
		initialCamera?: ModelViewCamera;
		includeHighlights?: boolean;
		fpsMode?: boolean;
		onModelPicked?: (picked: PickedModelFeature) => void;
		onModelMiss?: () => void;
		onResetViewChange?: (resetView: (() => void) | null) => void;
		onFpsModeChange?: (enabled: boolean) => void;
		onFpsStartChange?: (startFps: (() => void) | null) => void;
	}

	let {
		entries,
		initialCamera,
		includeHighlights = false,
		fpsMode = false,
		onModelPicked,
		onModelMiss,
		onResetViewChange,
		onFpsModeChange,
		onFpsStartChange
	}: Props = $props();
	let vectorContainer = $state<HTMLDivElement>();
	let vectorView: ReturnType<typeof openVectorModelView> | null = null;
	const requestViewRepaint = () =>
		vectorView ? vectorView.requestModelViewRepaint() : threeJsManager.requestModelViewRepaint();
	let interactionTarget = $state<HTMLButtonElement>();
	let isLoading = $state(true);
	let errorMessage = $state<string | null>(null);
	let isPointerLocked = $state(false);
	let fpsSpeedMultiplier = $state(1);
	const MODEL_VIEW_BACKGROUND =
		'radial-gradient(circle at 50% 42%, #26343d 0%, #151d24 48%, #080c10 100%)';
	let setFpsMode = (_enabled: boolean) => {};
	let handleFpsKeyDown = (_event: KeyboardEvent) => false;
	let handleFpsKeyUp = (_event: KeyboardEvent) => {};

	const close = () => {
		closeModelView();
	};

	const onKeydown = (event: KeyboardEvent) => {
		if (handleFpsKeyDown(event)) return;
		if (event.key === 'Escape') close();
	};
	const onKeyup = (event: KeyboardEvent) => {
		handleFpsKeyUp(event);
	};

	let pointerDownPosition: { x: number; y: number } | null = null;
	const onPointerDown = (event: PointerEvent) => {
		if (event.button === 0) pointerDownPosition = { x: event.clientX, y: event.clientY };
	};
	const onModelClick = async (event: MouseEvent) => {
		if (fpsMode || vectorView) return;
		const pointerDown = pointerDownPosition;
		pointerDownPosition = null;
		if (
			!pointerDown ||
			Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y) > 4
		) {
			return;
		}
		const picked = await threeJsManager.pickModelInActiveView({
			clientX: event.clientX,
			clientY: event.clientY
		});
		if (picked) {
			onModelPicked?.(picked);
			requestViewRepaint();
			return;
		}

		threeJsManager.clearModelHighlight();
		onModelMiss?.();
		requestViewRepaint();
	};
	onMount(() => {
		if (!interactionTarget) return;
		const target = interactionTarget;
		let session: ModelViewSession | null;
		try {
			if (entries.length === 1 && isVector3DEntry(entries[0]) && vectorContainer) {
				vectorView = openVectorModelView(entries[0], vectorContainer);
				session = vectorView.session;
			} else {
				session = threeJsManager.openModelView(
					entries.map((entry) => entry.id),
					initialCamera,
					includeHighlights
				);
			}
		} catch (error) {
			errorMessage = error instanceof Error ? error.message : 'モデルビューを開けませんでした。';
			isLoading = false;
			return;
		}
		if (!session) {
			errorMessage = 'モデルを地図に読み込んだ後に、もう一度開いてください。';
			isLoading = false;
			return;
		}
		const originalCanvasBackground = session.canvas.style.background;
		session.canvas.style.background = MODEL_VIEW_BACKGROUND;

		const controls = new OrbitControls(session.camera, target);
		controls.enableDamping = true;
		controls.dampingFactor = 0.08;
		controls.enablePan = true;
		controls.enableZoom = false;
		controls.screenSpacePanning = true;
		const zoomControls = new TrackballControls(session.camera, target);
		zoomControls.noPan = true;
		zoomControls.noRotate = true;
		zoomControls.zoomSpeed = 0.2;
		const pointerLockControls = new PointerLockControls(session.camera, target);
		const pressedKeys = new Set<string>();
		let fpsModeEnabled = false;
		let wheelRemainder = 0;
		let animationFrame = 0;
		let previousFrameTime = performance.now();
		const renderFrame = (timeMs: number) => {
			animationFrame = 0;
			const deltaSeconds = Math.min(Math.max((timeMs - previousFrameTime) / 1_000, 0), 0.1);
			previousFrameTime = timeMs;
			if (!fpsModeEnabled) {
				const orbitChanged = controls.update();
				zoomControls.target.copy(controls.target);
				zoomControls.update();
				if (orbitChanged) requestRender();
				return;
			}
			if (!pointerLockControls.isLocked || pressedKeys.size === 0) return;

			const distance = session.movementSpeed * fpsSpeedMultiplier * deltaSeconds;
			if (pressedKeys.has('KeyW')) pointerLockControls.moveForward(distance);
			if (pressedKeys.has('KeyS')) pointerLockControls.moveForward(-distance);
			if (pressedKeys.has('KeyA')) pointerLockControls.moveRight(-distance);
			if (pressedKeys.has('KeyD')) pointerLockControls.moveRight(distance);
			if (pressedKeys.has('Space')) session.camera.position.y += distance;
			if (pressedKeys.has('ShiftLeft') || pressedKeys.has('ShiftRight')) {
				session.camera.position.y -= distance;
			}
			requestRender();
		};
		const requestRender = () => {
			requestViewRepaint();
			if (animationFrame !== 0) return;
			animationFrame = requestAnimationFrame(renderFrame);
		};
		const onControlsChange = () => {
			requestRender();
		};
		controls.addEventListener('change', onControlsChange);
		// FPSの視点回転も、移動キーの入力とは独立して再描画する。
		pointerLockControls.addEventListener('change', onControlsChange);
		// TrackballControlsのホイール入力はupdate()で初めてカメラへ反映されるため、
		// 静止中でもstartイベントから描画フレームを起動する。
		zoomControls.addEventListener('start', onControlsChange);
		zoomControls.addEventListener('change', onControlsChange);
		setFpsMode = (enabled) => {
			fpsModeEnabled = enabled;
			controls.enabled = !enabled;
			zoomControls.enabled = !enabled;
			pressedKeys.clear();
			wheelRemainder = 0;
			if (!enabled && pointerLockControls.isLocked) pointerLockControls.unlock();
			requestRender();
		};
		setFpsMode(fpsMode);
		handleFpsKeyDown = (event) => {
			if (event.key === 'Escape' && fpsModeEnabled) {
				setFpsMode(false);
				onFpsModeChange?.(false);
				return true;
			}
			if (!fpsModeEnabled || !pointerLockControls.isLocked) return false;
			if (
				!['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight'].includes(event.code)
			) {
				return false;
			}
			event.preventDefault();
			pressedKeys.add(event.code);
			requestRender();
			return true;
		};
		handleFpsKeyUp = (event) => {
			pressedKeys.delete(event.code);
		};
		const onFpsWheel = (event: WheelEvent) => {
			if (!fpsModeEnabled || !pointerLockControls.isLocked) return;
			event.preventDefault();
			event.stopImmediatePropagation();
			if (!Number.isFinite(event.deltaY) || event.deltaY === 0) return;
			// 100px / 3行 / 1ページを1段とし、トラックパッドの微小入力を蓄積する。
			const delta =
				event.deltaY * (event.deltaMode === 1 ? 100 / 3 : event.deltaMode === 2 ? 100 : 1);
			if (Math.sign(delta) !== Math.sign(wheelRemainder)) wheelRemainder = 0;
			wheelRemainder += delta;
			const steps = Math.trunc(wheelRemainder / 100);
			if (steps === 0) return;
			wheelRemainder -= steps * 100;
			fpsSpeedMultiplier = Math.min(10, Math.max(0.1, fpsSpeedMultiplier * 1.2 ** -steps));
		};
		target.addEventListener('wheel', onFpsWheel, { passive: false, capture: true });
		const lockPointer = () => {
			if (!fpsModeEnabled || pointerLockControls.isLocked) return;
			// ブラウザが拒否した場合はクリック案内を残して再試行できるようにする。
			try {
				const request = target.requestPointerLock();
				request?.catch(() => {
					isPointerLocked = false;
				});
			} catch {
				isPointerLocked = false;
			}
		};
		const onPointerLocked = () => {
			isPointerLocked = true;
		};
		const unlockPointer = () => {
			isPointerLocked = false;
			wheelRemainder = 0;
			pressedKeys.clear();
			if (fpsModeEnabled) onFpsModeChange?.(false);
		};
		// ヘッダーのクリック中に呼び出し、ブラウザのユーザー操作としてロックを要求する。
		onFpsStartChange?.(() => {
			setFpsMode(true);
			lockPointer();
		});
		target.addEventListener('click', lockPointer);
		pointerLockControls.addEventListener('lock', onPointerLocked);
		pointerLockControls.addEventListener('unlock', unlockPointer);
		const syncControls = () => {
			const target = session.getTarget();
			controls.target.copy(target);
			zoomControls.target.copy(target);
			controls.update();
			zoomControls.update();
		};
		const resetView = () => {
			session.resetView();
			syncControls();
			requestRender();
		};
		onResetViewChange?.(resetView);
		syncControls();
		isLoading = false;

		const resizeObserver = new ResizeObserver(() => {
			session.resize();
			zoomControls.handleResize();
			requestRender();
		});
		resizeObserver.observe(session.container);

		return () => {
			resizeObserver.disconnect();
			cancelAnimationFrame(animationFrame);
			target.removeEventListener('click', lockPointer);
			target.removeEventListener('wheel', onFpsWheel, true);
			pointerLockControls.removeEventListener('lock', onPointerLocked);
			pointerLockControls.removeEventListener('unlock', unlockPointer);
			pointerLockControls.removeEventListener('change', onControlsChange);
			controls.removeEventListener('change', onControlsChange);
			zoomControls.removeEventListener('start', onControlsChange);
			zoomControls.removeEventListener('change', onControlsChange);
			controls.dispose();
			zoomControls.dispose();
			if (pointerLockControls.isLocked) pointerLockControls.unlock();
			pointerLockControls.dispose();
			session.canvas.style.background = originalCanvasBackground;
			onResetViewChange?.(null);
			onFpsStartChange?.(null);
			onFpsModeChange?.(false);
			setFpsMode = () => {};
			handleFpsKeyDown = () => false;
			handleFpsKeyUp = () => {};
			if (vectorView) {
				vectorView.closeModelView();
				vectorView = null;
			} else threeJsManager.closeModelView();
		};
	});

	$effect(() => {
		const entry = entries[0];
		if (entry && isVector3DEntry(entry)) {
			$state.snapshot(entry.style);
			vectorView?.update(entry);
		}
	});

	$effect(() => {
		setFpsMode(fpsMode);
	});
</script>

<svelte:window onkeydown={onKeydown} onkeyup={onKeyup} />

<section
	class="pointer-events-none fixed inset-0 z-0 overflow-hidden text-white"
	aria-label="3Dモデルビュー"
>
	<div bind:this={vectorContainer} class="pointer-events-none absolute inset-0"></div>
	<button
		type="button"
		bind:this={interactionTarget}
		class="pointer-events-auto absolute inset-0 cursor-pointer border-0 bg-transparent p-0 touch-none"
		aria-label="3Dモデル操作領域"
		onpointerdown={onPointerDown}
		onclick={onModelClick}
	></button>

	{#if fpsMode && !isPointerLocked && !isLoading && !errorMessage}
		<div class="pointer-events-none absolute inset-0 grid place-items-center p-6" role="status">
			<p class="rounded-2xl border border-white/20 bg-black/70 px-6 py-4 text-center shadow-lg">
				ここをクリックでFPS操作を開始します
			</p>
		</div>
	{/if}

	{#if fpsMode && isPointerLocked && !isLoading && !errorMessage}
		<div
			class="pointer-events-none absolute bottom-8 left-1/2 -translate-x-1/2 rounded-xl border border-white/20 bg-black/70 px-4 py-2 text-center text-sm shadow-lg"
		>
			<p class="tabular-nums">
				移動速度 ×{fpsSpeedMultiplier.toFixed(fpsSpeedMultiplier < 1 ? 2 : 1)}
			</p>
			<p class="mt-1 text-xs text-white/70">ホイール ↑ 速く ／ ↓ 遅く</p>
			<p class="mt-1 text-xs text-white/70">WASD：移動 ／ Esc：FPS操作を終了</p>
		</div>
	{/if}

	{#if isLoading || errorMessage}
		<div
			class="pointer-events-auto absolute inset-0 z-20 grid place-items-center bg-[#101915]/80 p-6 text-center"
		>
			<div
				class="max-w-sm rounded-2xl border border-white/15 bg-black/65 px-6 py-5 shadow-2xl backdrop-blur"
			>
				{#if isLoading}
					<p>モデルを準備しています</p>
				{:else}
					<p>{errorMessage}</p>
					<button class="mt-4 cursor-pointer text-sm text-[#bfe7d0] underline" onclick={close}
						>閉じる</button
					>
				{/if}
			</div>
		</div>
	{/if}
</section>
