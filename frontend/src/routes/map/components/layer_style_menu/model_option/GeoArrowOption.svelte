<script lang="ts">
	import Accordion from '$routes/map/components/atoms/Accordion.svelte';
	import Switch from '$routes/map/components/atoms/Switch.svelte';
	import RangeSlider from '$routes/map/components/atoms/RangeSlider.svelte';
	import BaseSelectMenu from '$routes/map/components/atoms/select/BaseSelectMenu.svelte';
	import MeshShadingControls from './MeshShadingControls.svelte';
	import ColorPicker from '$routes/map/components/atoms/ColorPicker.svelte';
	import type { Vector3DEntry } from '$routes/map/data/types/model';
	import { getGeoJsonColorProperties } from '$routes/map/utils/vector3d/color';
	import { mapStore } from '$routes/stores/map';

	interface Props {
		layerEntry: Vector3DEntry;
		showColorOption: boolean;
	}

	let { layerEntry = $bindable(), showColorOption = $bindable() }: Props = $props();

	let showMaterialOption = $state(false);
	let showTransformOption = $state(false);
	const isPolygon = $derived(layerEntry.format.geometryType === 'Polygon');
	const colorProperties = $derived(
		layerEntry.format.type === 'geojson-3d' ? getGeoJsonColorProperties(layerEntry.format.data) : []
	);

	$effect(() => {
		$state.snapshot(layerEntry.style);
		mapStore.setVector3DStyle(layerEntry);
	});
</script>

<Accordion label="色" icon="mdi:palette" bind:value={showColorOption}>
	{#if layerEntry.format.type === 'geojson-3d' && (colorProperties.length || layerEntry.style.colorProperty)}
		<label class="flex flex-col gap-2 text-sm">
			<span>色分け</span>
			<select
				class="rounded border border-white/20 bg-[#252525] px-3 py-2"
				value={layerEntry.style.colorProperty ?? ''}
				onchange={(event) => {
					layerEntry.style.colorProperty = event.currentTarget.value || undefined;
				}}
			>
				<option value="">単色</option>
				{#each colorProperties as key (key)}
					<option value={key}>属性の色（{key}）</option>
				{/each}
				{#if layerEntry.style.colorProperty && !colorProperties.includes(layerEntry.style.colorProperty)}
					<option value={layerEntry.style.colorProperty}>
						属性の色（{layerEntry.style.colorProperty}・有効な色なし）
					</option>
				{/if}
			</select>
		</label>
	{/if}
	<ColorPicker
		label={layerEntry.style.colorProperty ? '色がない部分の色' : '色'}
		bind:value={layerEntry.style.color}
	/>
</Accordion>

<Accordion label="マテリアル" icon="mdi:format-color-highlight" bind:value={showMaterialOption}>
	<Switch
		label="地中を表示"
		bind:value={
			() =>
				layerEntry.style.showThroughTerrain ??
				(layerEntry.format.type === 'geoarrow' || !isPolygon),
			(value) => {
				layerEntry.style.showThroughTerrain = value;
			}
		}
	/>
	{#if isPolygon}
		<Switch
			label="ワイヤーフレーム表示"
			bind:value={
				() => layerEntry.style.wireframe ?? false,
				(value) => {
					layerEntry.style.wireframe = value;
				}
			}
		/>
		<div class="my-2">
			<p class="text-sm text-base">描画面</p>
			<BaseSelectMenu
				items={[
					{ key: 'double', name: '両面' },
					{ key: 'front', name: '表面のみ' }
				]}
				bind:selectedKey={
					() => layerEntry.style.faceSide ?? 'front',
					(value) => {
						if (value === 'double' || value === 'front') layerEntry.style.faceSide = value;
					}
				}
			/>
		</div>
		<Switch
			label="エッジ表示"
			bind:value={
				() => layerEntry.style.outline?.enabled ?? true,
				(enabled) => {
					layerEntry.style.outline = { ...layerEntry.style.outline, enabled };
				}
			}
		/>
		{#if layerEntry.style.outline?.enabled !== false}
			<ColorPicker
				label="エッジ色"
				bind:value={
					() => layerEntry.style.outline?.color ?? layerEntry.style.color,
					(color) => {
						layerEntry.style.outline = { enabled: true, ...layerEntry.style.outline, color };
					}
				}
			/>
			<RangeSlider
				label="エッジの太さ (px)"
				min={0.5}
				max={10}
				step={0.5}
				bind:value={
					() => layerEntry.style.outline?.width ?? (layerEntry.format.type === 'geoarrow' ? 2 : 1),
					(width) => {
						if (width !== undefined)
							layerEntry.style.outline = { enabled: true, ...layerEntry.style.outline, width };
					}
				}
			/>
		{/if}
		<MeshShadingControls bind:shading={layerEntry.style.shading} />
	{/if}
</Accordion>

<Accordion label="高さ調整" icon="mdi:arrow-up-down" bind:value={showTransformOption}>
	<RangeSlider
		label="高さオフセット (m)"
		min={-1000}
		max={1000}
		step={0.1}
		bind:value={
			() => layerEntry.style.heightOffset ?? 0,
			(value) => {
				if (value !== undefined && Number.isFinite(value)) layerEntry.style.heightOffset = value;
			}
		}
	/>
</Accordion>
