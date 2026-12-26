<script lang="ts">
	import {
		activeLayerIdsStore,
		createEntry,
		finishPending
	} from './data-menu-thumbnail-dependencies';
	import DataMenuSlot from '../../src/routes/map/components/data_menu/DataMenuSlot.svelte';
	import type { MorivisLayerEntry } from '../../src/routes/map/data/types';

	let entry = $state<MorivisLayerEntry>(createEntry('healthy'));
	let selected = $state<MorivisLayerEntry | null>(null);
	const select = (id: string) => {
		selected = null;
		const next = createEntry(id);
		entry = id === 'mbtiles' ? { ...next, format: { ...next.format, type: 'mbtiles' } } : next;
	};
</script>

<nav>
	{#each ['healthy', 'broken', 'cover', 'healthy-cover', 'rejected', 'empty', 'pending', 'mbtiles'] as id (id)}
		<button onclick={() => select(id)}>show-{id}</button>
	{/each}
	<button onclick={finishPending}>finish-pending</button>
</nav>
<div data-testid="card" style="width: 256px; height: 342px;">
	<DataMenuSlot
		dataEntry={entry}
		bind:showDataEntry={selected}
		itemHeight={342}
		index={0}
		isLeftEdge={false}
		isRightEdge={false}
		isTopEdge={false}
	/>
</div>
<output data-testid="selected">{selected?.id ?? 'none'}</output>
<output data-testid="added">{$activeLayerIdsStore.join(',') || 'none'}</output>
