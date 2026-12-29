<script lang="ts">
	import GaussianSplatOption from './model_option/GaussianSplatOption.svelte';
	import GeoArrowOption from './model_option/GeoArrowOption.svelte';
	import MeshOption from './model_option/MeshOption.svelte';
	import PointCloudOption from './model_option/PoinbtCloudOption..svelte';
	import Tiles3DMeshOption from './model_option/Tiles3DMeshOption.svelte';

	import Icon from '$lib/components/svgs/Icon.svelte';
	import MdiMapMarkerRadiusOutlineIcon from '$lib/components/svgs/icons/mdi/MapMarkerRadiusOutlineIcon.svelte';
	import type {
		MorivisModelEntry,
		Vector3DEntry,
		GaussianSplatEntry,
		MeshEntry,
		MeshStyle,
		ThreeModelEntry,
		Tiles3DMeshStyleEntry,
		PointCloudStyleEntry
	} from '$routes/map/data/types/model';
	import { isModelViewEntry } from '$routes/map/utils/three/model-view-entry';
	import { threeJsManager } from '$routes/map/utils/three/layer-manager';
	import { closeModelView, modelViewRequest, openModelView } from '$routes/stores';
	import { activeLayerIdsStore } from '$routes/stores/layers';
	import { mapStore } from '$routes/stores/map';
	import { modelGeoreferenceRequest } from '$routes/stores/ui';

	interface Props {
		layerEntry: MorivisModelEntry;
		showColorOption: boolean;
		showDimensionOption: boolean;
	}

	let {
		layerEntry = $bindable(),
		showColorOption = $bindable(),
		showDimensionOption = $bindable()
	}: Props = $props();

	const isThreeMeshEntry = (entry: MorivisModelEntry): entry is MeshEntry<MeshStyle> => {
		return entry.style.type === 'mesh' && entry.format.type !== '3d-tiles';
	};

	const isThreeModelEntry = (entry: MorivisModelEntry): entry is ThreeModelEntry => {
		return isThreeMeshEntry(entry) || entry.style.type === 'gaussian-splat';
	};

	const isTiles3DMeshEntry = (entry: MorivisModelEntry): entry is Tiles3DMeshStyleEntry => {
		return entry.style.type === '3d-tiles-mesh';
	};
	const isCurrentModelView = $derived(
		isModelViewEntry(layerEntry) &&
			$modelViewRequest?.entryIds.length === 1 &&
			$modelViewRequest.entryIds[0] === layerEntry.id
	);
	let isOpeningModelView = $state(false);

	const openSingleModelView = async () => {
		if (!isModelViewEntry(layerEntry)) return;
		if (isCurrentModelView) {
			closeModelView();
			return;
		}

		isOpeningModelView = true;
		try {
			if (isThreeModelEntry(layerEntry)) await threeJsManager.loadHighestDetailLod(layerEntry.id);
			openModelView(layerEntry.id);
		} finally {
			isOpeningModelView = false;
		}
	};

	$effect(() => {
		if (!isThreeMeshEntry(layerEntry)) return;
		$state.snapshot(layerEntry.style);
		mapStore.setModelStyle(layerEntry);
	});
</script>

{#if layerEntry && layerEntry.type === 'model'}
	{#if layerEntry.style.type === 'point-cloud'}
		<!-- Model options go here -->
		<PointCloudOption bind:layerEntry={layerEntry as PointCloudStyleEntry} bind:showColorOption />
	{/if}

	{#if isTiles3DMeshEntry(layerEntry)}
		<Tiles3DMeshOption bind:layerEntry bind:showColorOption />
	{/if}

	{#if isModelViewEntry(layerEntry)}
		<div class="px-4 py-3">
			<button
				class="c-btn-confirm flex w-full items-center justify-center gap-2 rounded-full p-2 text-sm disabled:cursor-wait disabled:opacity-70"
				onclick={openSingleModelView}
				disabled={isOpeningModelView}
			>
				<Icon
					icon={isCurrentModelView ? 'material-symbols:close-rounded' : 'mdi:cube-scan'}
					class="h-5 w-5"
				/>
				{isOpeningModelView
					? '高画質モデルを読み込み中...'
					: isCurrentModelView
						? 'モデルビューを閉じる'
						: 'モデルビューで開く'}
			</button>
			{#if isThreeModelEntry(layerEntry) && $activeLayerIdsStore.includes(layerEntry.id) && (layerEntry.style.transformOptions?.georeference ?? true)}
				<button
					type="button"
					class="c-btn-sub mt-2 flex w-full items-center justify-center gap-2 rounded-full p-2 text-sm"
					onclick={() => {
						closeModelView();
						modelGeoreferenceRequest.set(layerEntry.id);
					}}
				>
					<MdiMapMarkerRadiusOutlineIcon class="h-5 w-5" />
					位置合わせをする
				</button>
			{/if}
		</div>
		{#if layerEntry.style.type === 'geoarrow'}
			<GeoArrowOption bind:layerEntry={layerEntry as Vector3DEntry} bind:showColorOption />
		{:else if isThreeMeshEntry(layerEntry)}
			<MeshOption bind:layerEntry bind:showColorOption bind:showDimensionOption />
		{:else if layerEntry.style.type === 'gaussian-splat'}
			<GaussianSplatOption
				bind:layerEntry={layerEntry as GaussianSplatEntry}
				bind:showColorOption
			/>
		{/if}
	{/if}
{/if}

<style>
</style>
