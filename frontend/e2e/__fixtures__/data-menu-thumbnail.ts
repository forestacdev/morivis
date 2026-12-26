import { mount } from 'svelte';
import DataMenuThumbnailHarness from './DataMenuThumbnailHarness.svelte';
import RecommendedThumbnailHarness from './RecommendedThumbnailHarness.svelte';

mount(
	document.body.dataset.harness === 'recommended'
		? RecommendedThumbnailHarness
		: DataMenuThumbnailHarness,
	{ target: document.body }
);
