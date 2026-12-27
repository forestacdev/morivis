<script lang="ts">
	import DOMPurify from 'dompurify';
	import gsap from 'gsap';
	import { onMount } from 'svelte';
	import { fade } from 'svelte/transition';

	import FacIcon from '$lib/components/svgs/FacIcon.svelte';
	import Icon from '$lib/components/svgs/Icon.svelte';
	import AkarIconsEyeIcon from '$lib/components/svgs/icons/akar-icons/EyeIcon.svelte';
	import EmojioneMonotoneMapOfJapanIcon from '$lib/components/svgs/icons/emojione-monotone/MapOfJapanIcon.svelte';
	import FxemojiWorldmapIcon from '$lib/components/svgs/icons/fxemoji/WorldmapIcon.svelte';
	import IcRoundMinusIcon from '$lib/components/svgs/icons/ic/RoundMinusIcon.svelte';
	import LetsIconsCheckFillIcon from '$lib/components/svgs/icons/lets-icons/CheckFillIcon.svelte';
	import MaterialSymbolsAddIcon from '$lib/components/svgs/icons/material-symbols/AddIcon.svelte';
	import UiLockIcon from '$lib/components/svgs/icons/ui/LockIcon.svelte';
	import PrefectureIcon from '$lib/components/svgs/prefectures/PrefectureIcon.svelte';
	import { getAttributionName } from '$routes/map/data/entries/_meta_data/_attribution';
	import { getPrefectureCode } from '$routes/map/data/pref';
	import type { MorivisLayerEntry } from '$routes/map/data/types';
	import { getLayerIcon, getLayerType } from '$routes/map/utils/entries';
	import type { ImageResult } from '$routes/map/utils/image';
	import { getLayerImage } from '$routes/map/utils/image';
	import { CoverImageManager } from '$routes/map/utils/image';
	import { getBaseMapImageUrl } from '$routes/map/utils/image/vector';
	import { checkPc } from '$routes/map/utils/platform/viewport';
	import { activeLayerIdsStore } from '$routes/stores/layers';
	import { showNotification, showLayerAddedNotification } from '$routes/stores/notification';
	import { isMobile, showDataMenu } from '$routes/stores/ui';

	interface Props {
		dataEntry: MorivisLayerEntry;
		showDataEntry: MorivisLayerEntry | null;
		itemHeight: number;
		index: number;
		isLeftEdge: boolean;
		isRightEdge: boolean;
		isTopEdge: boolean;
		spinToken?: number;
		previewOnly?: boolean;
	}

	let {
		dataEntry,
		showDataEntry = $bindable(),
		itemHeight = $bindable(),
		index,
		isLeftEdge,
		isRightEdge,
		isTopEdge,
		spinToken = 0,
		previewOnly = false
	}: Props = $props();

	let isHover = $state(false);
	// Blob URLとクリーンアップ関数を管理するための状態

	let isImageError = $state<boolean>(false);
	let isImageLoading = $state(true);
	let isBaseMapError = $state(false);
	let imageResult = $state<ImageResult>();
	const canInteract = $derived(!isImageLoading && !isImageError);

	let layerType = $derived.by(() => {
		return getLayerType(dataEntry);
	});

	let lastSpinToken = $state(0);
	let card3d = $state<HTMLDivElement | null>(null);
	let isAnimating = $state(false);

	// 画像読み込み完了後のクリーンアップ
	const handleImageLoad = (_imageResult: ImageResult) => {
		if (_imageResult !== imageResult) return;
		isImageLoading = false;
		if (_imageResult.cleanup) {
			_imageResult.cleanup();
		}
	};
	const handleImageError = (failedImage?: ImageResult) => {
		if (failedImage && failedImage !== imageResult) return;
		isImageError = true;
		isImageLoading = false;
		imageResult?.cleanup?.();
	};

	let isAdded = $derived.by(() => {
		return $activeLayerIdsStore.includes(dataEntry.id);
	});
	let container = $state<HTMLElement | null>(null);

	const updateItemHeight = (newHeight: number) => {
		itemHeight = newHeight + 20;
	};

	onMount(() => {
		if (card3d) {
			gsap.set(card3d, {
				rotationY: 0,
				transformStyle: 'preserve-3d'
			});
		}

		window?.addEventListener('resize', () => {
			if (container) {
				const h = container.clientHeight;
				updateItemHeight(h);
			}
		});
	});

	$effect(() => {
		if (container) {
			const h = container.clientHeight;
			updateItemHeight(h);
		}
	});

	$effect(() => {
		let current = true;
		isImageError = false;
		isImageLoading = true;
		isBaseMapError = false;
		imageResult = undefined;
		const promise: Promise<ImageResult | undefined> = dataEntry.metaData.coverImage
			? Promise.resolve({ url: dataEntry.metaData.coverImage })
			: getLayerImage(dataEntry);

		promise
			.then((result) => {
				if (!current) {
					result?.cleanup?.();
					return;
				}
				imageResult = result;
				if (!result?.url || result.failed) handleImageError();
			})
			.catch((error) => {
				if (!current) return;
				console.error('Error generating icon image:', error);
				handleImageError();
			});

		// 仮想リストで別のデータに切り替わった後の応答は反映しない。
		return () => {
			current = false;
		};
	});

	const animateCardSpin = () => {
		if (!card3d || isAnimating) return;

		isAnimating = true;
		gsap.to(card3d, {
			rotationY: '+=360',
			duration: 0.95,
			ease: 'power3.inOut',
			onComplete: () => {
				isAnimating = false;
			}
		});
	};

	const addData = (id: string) => {
		if (!canInteract) return;
		// animateCardSpin();
		activeLayerIdsStore.add(id);
		showLayerAddedNotification(dataEntry);
	};
	const deleteData = (id: string) => {
		activeLayerIdsStore.remove(id);
	};

	let prefCode = $derived.by(() => {
		return getPrefectureCode(dataEntry.metaData.location);
	});

	showDataMenu.subscribe((value) => {
		if (value) {
			if (container) {
				const h = container.clientHeight;
				updateItemHeight(h);
			}
		}
	});

	const getTransformOrigin = () => {
		// 角の場合
		// if (isTopEdge && isLeftEdge) return 'top left';
		// if (isTopEdge && isRightEdge) return 'top right';

		// // 辺の場合
		// if (isTopEdge) return 'top';
		// if (isLeftEdge) return 'left';
		// if (isRightEdge) return 'right';

		// 中央の場合
		return 'center';
	};

	const getHoverTransform = () => {
		if (!isHover || !canInteract) return 'translate3d(0, 0, 0) scale(1) rotate(0deg)';

		const translateX = isLeftEdge ? '20px' : isRightEdge ? '-20px' : '0';
		const translateY = isTopEdge ? '20px' : '0';

		return `translate3d(${translateX}, ${translateY}, 0) scale(1.05) rotate(3deg)`;
	};

	$effect(() => {
		if (!spinToken || spinToken === lastSpinToken) return;

		lastSpinToken = spinToken;
		animateCardSpin();
	});

	const formatDescription = (text: string): string => {
		// 先頭の改行を除去
		const trimmedText = text.replace(/^\n+/, '');

		const urlRegex = /(https?:\/\/[^\s））\]」」＞>、。,]+)/g;
		const linked = trimmedText.replace(urlRegex, (url) => {
			return `<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`;
		});
		const withBreaks = linked.replace(/\n/g, '<br>');
		return DOMPurify.sanitize(withBreaks, {
			ALLOWED_TAGS: ['a', 'br'],
			ALLOWED_ATTR: ['href', 'target', 'rel']
		});
	};

	let isSelected = $derived.by(() => {
		return showDataEntry?.id === dataEntry.id;
	});
</script>

<div
	class="relative flex aspect-3/4 shrink-0 grow flex-col items-center overflow-visible rounded-lg transition-all duration-220 select-none perspective-distant {isHover
		? 'z-10'
		: ''}"
	style="transform-origin: {getTransformOrigin()}; transform: {!isSelected
		? getHoverTransform()
		: 'translate3d(0, 0, 0) scale(1) rotate(0deg)'};"
	bind:this={container}
	onmouseover={() => (checkPc() && !previewOnly && canInteract ? (isHover = true) : null)}
	onmouseleave={() => (checkPc() ? (isHover = false) : null)}
	onfocus={() => (checkPc() && !previewOnly && canInteract ? (isHover = true) : null)}
	onblur={() => (checkPc() ? (isHover = false) : null)}
	role="group"
>
	<!-- 追加ボタン -->
	{#if canInteract && !previewOnly && isHover && !isAnimating && !isSelected}
		<div transition:fade={{ duration: 200 }} class="absolute top-2 right-2 z-10 shrink-0">
			{#if isAdded}
				<button
					onclick={(e) => {
						e.stopPropagation();
						deleteData(dataEntry.id);
					}}
					class="c-btn-sub grid place-items-center p-1"
				>
					<IcRoundMinusIcon class=" h-6 w-6" />
				</button>
			{:else}
				<button
					aria-label="データを追加"
					disabled={!canInteract}
					onclick={(e) => {
						e.stopPropagation();
						addData(dataEntry.id);
					}}
					class="c-btn-confirm grid place-items-center p-1"
				>
					<MaterialSymbolsAddIcon class=" h-6 w-6" />
				</button>
			{/if}
		</div>
		{#if import.meta.env.DEV && !dataEntry.metaData.mapImage && dataEntry.type === 'vector'}
			<!-- タグ -->
			<button
				transition:fade={{ duration: 150 }}
				onclick={() => {
					// エクスポート処理を実装
					console.log('Export button clicked');
					CoverImageManager.export(dataEntry.id);
				}}
				class="absolute top-8 z-10 flex cursor-pointer items-center rounded-full bg-white/50 p-2"
			>
				エクスポート
			</button>
		{/if}
	{/if}
	<div bind:this={card3d} class="card-3d relative h-full w-full">
		<button
			aria-label={previewOnly ? dataEntry.metaData.name : undefined}
			aria-pressed={previewOnly ? isSelected : undefined}
			disabled={!canInteract}
			aria-busy={isImageLoading}
			onclick={() => {
				if (canInteract && !isAdded) showDataEntry = dataEntry;
			}}
			class="flip-face card-front absolute inset-0 flex h-full w-full cursor-pointer disabled:cursor-default flex-col overflow-hidden rounded-lg bg-black {canInteract &&
			(isHover || isSelected)
				? 'border-accent c-set-glow shadow-lg'
				: 'border-main'}"
		>
			<div class="group relative flex aspect-square w-full shrink-0 overflow-hidden bg-black">
				{#if dataEntry.metaData.xyzImageTile && !dataEntry.metaData.coverImage && !isImageError && !isBaseMapError && dataEntry.type === 'vector'}
					<!-- 背景地図画像 -->
					<img
						src={getBaseMapImageUrl(dataEntry.metaData.xyzImageTile)}
						class="c-basemap-img absolute h-full w-full object-cover transition-transform duration-150"
						alt="背景地図画像"
						loading="lazy"
						onerror={() => {
							console.error('Image loading failed: BaseMap Image');
							isBaseMapError = true;
						}}
					/>
				{/if}
				{#if imageResult && !isImageError}
					{#key imageResult}
						{@const loadedImage = imageResult}
						<img
							src={loadedImage.url}
							class="c-no-drag-icon absolute h-full w-full object-cover transition-transform duration-150"
							alt={dataEntry.metaData.name}
							onload={() => handleImageLoad(loadedImage)}
							loading="lazy"
							onerror={() => handleImageError(loadedImage)}
						/>
					{/key}
				{/if}
				<div class="pointer-events-none absolute h-full w-full">
					<div class="c-vignette absolute h-full w-full"></div>
				</div>
				<!-- オーバーレイ -->
				{#if !isHover}
					<div
						transition:fade={{ duration: 150 }}
						class="pointer-events-none absolute h-full w-full"
					>
						<div class="c-gradient absolute h-full w-full"></div>
					</div>
				{/if}
				{#if canInteract && isHover && !isAdded && !isSelected}
					<div
						transition:fade={{ duration: 150 }}
						class="pointer-events-none absolute grid h-full w-full place-items-center"
					>
						<div
							class="flex items-center justify-center gap-1 rounded-full bg-black/80 p-2 px-4 text-lg text-white"
						>
							<AkarIconsEyeIcon class="h-7 w-7" /><span>プレビュー</span>
						</div>
					</div>
				{/if}

				{#if !isImageError && isAdded && !isSelected}
					<div
						transition:fade={{ duration: 150 }}
						class="pointer-events-none absolute grid h-full w-full place-items-center"
					>
						<div
							class=" flex w-full items-center justify-center gap-1 bg-black/60 p-2 px-4 text-lg text-white"
						>
							<LetsIconsCheckFillIcon class="h-7 w-7" /><span>追加済み</span>
						</div>
					</div>
				{/if}

				<!-- レイヤータイプアイコン -->
				{#if layerType}
					<div
						class="bounded-full bg-base absolute rounded-full border-3 border-gray-900 p-1.5 text-gray-900 max-lg:top-1 max-lg:left-1 lg:top-2 lg:left-2"
					>
						<Icon icon={getLayerIcon(layerType)} class="max-lg:h-5 max-lg:w-5 lg:h-5 lg:w-5" />
					</div>
				{/if}

				<!-- タグ -->
				{#if !$isMobile}
					<div class="absolute bottom-[0px] flex items-center gap-1 p-4 text-gray-300">
						{#each dataEntry.metaData.tags as tag, tagIndex (tagIndex)}
							<span class="bg-sub rounded-lg p-1 px-2 text-xs">{tag}</span>
						{/each}
					</div>
				{/if}
			</div>

			<!-- 詳細情報 -->
			<div
				class="relative flex h-full w-full flex-col items-end justify-end gap-1 bg-black pb-4 max-lg:p-1 lg:p-2"
			>
				<!-- タイトル -->
				<div
					class="flex h-full w-full flex-col justify-center text-left text-white lg:gap-1 lg:pl-2"
				>
					<span class="max-lg:text-md max-lg:leading-5 lg:text-lg lg:leading-6"
						>{dataEntry.metaData.name}</span
					>
					<!-- 出典 -->
					<span class="text-left text-xs text-gray-400">
						{getAttributionName(dataEntry.metaData.attribution)}</span
					>
					<!-- 場所アイコン -->
					<div
						class="absolute right-0 bottom-0 grid h-full place-items-center opacity-20 max-lg:pr-1 lg:pr-2"
					>
						{#if dataEntry.metaData.location === '森林文化アカデミー'}
							<div class="grid place-items-center [&_path]:fill-gray-500">
								<FacIcon width={'60px'} />
							</div>
						{/if}
						{#if prefCode}
							<div class="grid aspect-square place-items-center [&_path]:fill-gray-500">
								<PrefectureIcon width={'80px'} code={prefCode} />
							</div>
							<!-- <span class="absolute text-base text-xs">{dataEntry.metaData.location}</span> -->
						{/if}
						{#if dataEntry.metaData.location === '全国'}
							<div class="grid place-items-center">
								<EmojioneMonotoneMapOfJapanIcon class="h-20 w-20 text-gray-500" />
								<!-- <span class="absolute text-base text-xs">{dataEntry.metaData.location}</span> -->
							</div>
						{/if}
						{#if dataEntry.metaData.location === '世界'}
							<div class="grid place-items-center">
								<FxemojiWorldmapIcon class="h-20 w-20 [&_path]:fill-gray-500" />
								<!-- <span class="absolute text-base text-xs">{dataEntry.metaData.location}</span> -->
							</div>
						{/if}
					</div>
				</div>
			</div>
		</button>

		{#if isImageError}
			<!-- 無効化したプレビューボタンの外に置き、リンクやボタンを操作できるようにする。 -->
			<div
				class="flip-face card-front absolute inset-x-0 top-0 z-10 flex aspect-square flex-col items-center justify-center gap-3 rounded-t-lg bg-gray-900 px-3 text-center text-sm text-gray-300"
				role="status"
			>
				<div
					class="grid size-14 shrink-0 place-items-center rounded-full border border-white/15 bg-white/5 text-gray-400 shadow-inner lg:size-16"
					aria-hidden="true"
				>
					<UiLockIcon class="h-8 w-8 lg:h-9 lg:w-9" />
				</div>
				<p>配信元からデータを取得できません</p>
				{#if dataEntry.metaData.downloadUrl}
					<a
						href={dataEntry.metaData.downloadUrl}
						target="_blank"
						rel="noopener noreferrer"
						class="text-white underline underline-offset-4 hover:text-gray-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
					>
						配布ページを開く
					</a>
				{/if}
				{#if import.meta.env.DEV && !previewOnly && !isAdded}
					<button
						type="button"
						onclick={() => {
							showDataEntry = dataEntry;
						}}
						class="shrink-0 cursor-pointer rounded-full border border-white/30 px-3 py-1 text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
					>
						それでも開く
					</button>
				{/if}
			</div>
		{/if}

		<!-- カード裏面 -->
		<div
			class="flip-face card-back absolute inset-0 h-full w-full overflow-hidden rounded-lg bg-black {isHover ||
			isSelected
				? 'border-accent c-set-glow shadow-lg'
				: 'border-main'}"
		>
			<!-- 背景 -->
			<div class="absolute -z-10 grid h-full w-full place-items-center p-6 opacity-5">
				{#if dataEntry.metaData.location === '森林文化アカデミー'}
					<div class="[&_path]:fill-base grid aspect-square place-items-center">
						<FacIcon width={'100%'} />
					</div>
				{/if}
				{#if prefCode}
					<div class="[&_path]:fill-base grid aspect-square w-full place-items-center">
						<PrefectureIcon width={'100%'} code={prefCode} />
					</div>
					<!-- <span class="absolute text-base text-xs">{dataEntry.metaData.location}</span> -->
				{/if}
				{#if dataEntry.metaData.location === '全国'}
					<div class="grid aspect-square w-full place-items-center">
						<EmojioneMonotoneMapOfJapanIcon class="h-full w-full text-base" />
						<!-- <span class="absolute text-base text-xs">{dataEntry.metaData.location}</span> -->
					</div>
				{/if}
				{#if dataEntry.metaData.location === '世界'}
					<div class="grid aspect-square w-full place-items-center">
						<FxemojiWorldmapIcon class="[&_path]:fill-base h-full w-full" />
						<!-- <span class="absolute text-base text-xs">{dataEntry.metaData.location}</span> -->
					</div>
				{/if}
			</div>
		</div>
	</div>
</div>

<style>
	/* カード裏面・表面の共通スタイル */
	.card-3d {
		height: 100%;
		transform-style: preserve-3d;
	}

	.flip-face {
		backface-visibility: hidden;
		-webkit-backface-visibility: hidden;
		will-change: transform;
	}

	.card-front {
		transform: rotateY(0deg);
	}

	.card-back {
		transform: rotateY(180deg);
	}

	/* カード表面のスタイル */

	.c-set-glow {
		filter: drop-shadow(0 0 3px var(--color-accent));
	}
	.c-vignette {
		box-shadow:
			inset 0 0 100px rgba(0, 0, 0, 0.4),
			inset 0 0 200px rgba(0, 0, 0, 0.2);
	}

	.c-gradient {
		background: linear-gradient(
			0deg,
			rgb(0, 0, 0) 0%,

			rgba(233, 233, 233, 0) 100%
		);
	}
</style>
