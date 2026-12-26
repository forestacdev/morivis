<script lang="ts">
	import { fade } from 'svelte/transition';

	import type { MorivisLayerEntry } from '$routes/map/data/types';
	import { getLayerImage, type ImageResult } from '$routes/map/utils/image';
	import { getBaseMapImageUrl } from '$routes/map/utils/image/vector';

	interface Props {
		dataEntry: MorivisLayerEntry;
		isSelected: boolean;
		onload: (id: string) => void;
		onerror: (id: string) => void;
	}

	let { dataEntry, onload, onerror }: Props = $props();
	let isBaseMapError = $state(false);
	let imageResult = $state<ImageResult>();

	// 画像読み込み完了後のクリーンアップ
	const handleImageLoad = (_imageResult: ImageResult) => {
		if (_imageResult !== imageResult) return;
		_imageResult.cleanup?.();
		onload(dataEntry.id);
	};
	const handleImageError = (_imageResult: ImageResult) => {
		if (_imageResult !== imageResult) return;
		_imageResult.cleanup?.();
		onerror(dataEntry.id);
	};

	$effect(() => {
		let current = true;
		const id = dataEntry.id;
		imageResult = undefined;
		isBaseMapError = false;
		const promise: Promise<ImageResult | undefined> = dataEntry.metaData.coverImage
			? Promise.resolve({ url: dataEntry.metaData.coverImage })
			: getLayerImage(dataEntry);
		promise
			.then((result) => {
				if (!current) {
					result?.cleanup?.();
					return;
				}
				if (!result?.url || result.failed) {
					result?.cleanup?.();
					onerror(id);
					return;
				}
				imageResult = result;
			})
			.catch((error) => {
				if (!current) return;
				console.error('Error generating recommended image:', error);
				onerror(id);
			});
		return () => {
			current = false;
		};
	});
</script>

<div class="flex w-full">
	{#if imageResult}
		{#key imageResult}
			{@const loadedImage = imageResult}
			{#if dataEntry.metaData.xyzImageTile && !dataEntry.metaData.coverImage && !isBaseMapError && dataEntry.type === 'vector'}
				<!-- 背景地図画像 -->
				<img
					transition:fade={{ duration: 200 }}
					src={getBaseMapImageUrl(dataEntry.metaData.xyzImageTile)}
					class="c-basemap-img absolute h-full w-full object-cover opacity-50 transition-transform duration-150 {dataEntry
						.format.geometryType === 'Point'
						? 'scale-200'
						: ''}"
					alt="背景地図画像"
					loading="lazy"
					onerror={() => {
						console.error('Image loading failed: BaseMap Image');
						isBaseMapError = true;
					}}
				/>
			{/if}
			<img
				transition:fade={{ duration: 200 }}
				src={loadedImage.url}
				class="c-no-drag-icon absolute h-full w-full object-cover transition-transform duration-150 {dataEntry.type ===
					'vector' && dataEntry.format.geometryType === 'Point'
					? 'scale-200'
					: ''}"
				alt={dataEntry.metaData.name}
				onload={() => handleImageLoad(loadedImage)}
				loading="lazy"
				onerror={() => handleImageError(loadedImage)}
			/>
			<div class="pointer-events-none absolute h-full w-full">
				<div class="c-vignette c-gradient absolute h-full w-full"></div>
			</div>
		{/key}
	{/if}

	<div class="bg-opacity-50 absolute bottom-0 left-0 w-full pb-2 text-center text-xs text-gray-300">
		{dataEntry.metaData.name}
	</div>
</div>

<style>
	.c-vignette {
		box-shadow:
			inset 0 0 100px rgba(0, 0, 0, 0.3),
			inset 0 0 100px rgba(0, 0, 0, 0.3);
	}

	.c-gradient {
		background: linear-gradient(0deg, rgb(0, 0, 0) 0%, rgba(233, 233, 233, 0) 100%);
	}
</style>
