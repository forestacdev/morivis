<script lang="ts">
	import { finishPending, setRecommendedEntries } from './data-menu-thumbnail-dependencies';
	import { setResetLayerEntries } from '../../src/routes/map/components/layer_menu/context';
	import RecommendedData from '../../src/routes/map/components/layer_menu/RecommendedData.svelte';
	import type { MorivisLayerEntry } from '../../src/routes/map/data/types';

	setResetLayerEntries(() => {});
	let selected = $state<MorivisLayerEntry | null>(null);
	let dragging = $state(false);
	const setDragging = (value: boolean) => {
		dragging = value;
	};
	const healthyIds = Array.from({ length: 16 }, (_, index) => `healthy-${index}`);
</script>

<nav>
	<button
		onclick={() => setRecommendedEntries(['broken', 'cover', 'rejected', 'empty', ...healthyIds])}
		>mixed</button
	>
	<button onclick={() => setRecommendedEntries(['broken', 'cover', 'rejected', 'empty'])}
		>all-failed</button
	>
	<button onclick={() => setRecommendedEntries(['pending'])}>pending</button>
	<button onclick={() => setRecommendedEntries(['healthy-cover'])}>healthy</button>
	<button onclick={finishPending}>finish-pending</button>
</nav>
<div data-testid="recommended" style="width: 500px;">
	<RecommendedData
		bind:showDataEntry={selected}
		isLayerDragging={false}
		isDeleteOverlayActive={false}
		setRecommendedDataDragging={setDragging}
	/>
</div>
<output data-testid="recommended-selected">{selected?.id ?? 'none'}</output>
<output data-testid="recommended-dragging">{String(dragging)}</output>
