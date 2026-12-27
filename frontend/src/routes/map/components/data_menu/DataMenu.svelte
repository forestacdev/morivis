<script lang="ts">
	import { scale } from 'svelte/transition';
	import VirtualList from 'svelte-tiny-virtual-list';

	import MaterialSymbolsAddIcon from '$lib/components/svgs/icons/material-symbols/AddIcon.svelte';
	import MaterialSymbolsDataSaverOnRoundedIcon from '$lib/components/svgs/icons/material-symbols/DataSaverOnRoundedIcon.svelte';
	import StreamlineSadFaceIcon from '$lib/components/svgs/icons/streamline/SadFaceIcon.svelte';
	import UiCloseIcon from '$lib/components/svgs/icons/ui/CloseIcon.svelte';
	import HorizontalSelectBox from '$routes/map/components/atoms/HorizontalSelectBox.svelte';
	import DataSlot from '$routes/map/components/data_menu/DataMenuSlot.svelte';
	import UploadPane from '$routes/map/components/data_menu/UploadPane.svelte';
	import { geoDataEntries, layerDataFuse } from '$routes/map/data/entries';
	import type { MorivisLayerEntry } from '$routes/map/data/types';
	import { SUPPORTED_FILE_GROUPS, type DialogType, type UploadFiles } from '$routes/map/types';
	import { encode } from '$routes/map/utils/data/normalize';
	import { activeLayerIdsStore } from '$routes/stores/layers';
	import { isMobile, isStyleEdit, showDataMenu } from '$routes/stores/ui';

	const mobileFileAccept = SUPPORTED_FILE_GROUPS.filter((group) =>
		['gpx', 'geophoto', 'pointcloud'].includes(group.id)
	)
		.flatMap((group) => group.extensions)
		.join(',');

	interface Props {
		showDataEntry: MorivisLayerEntry | null;
		dropFile: UploadFiles;
		showDialogType: DialogType;
		remoteGeoZarrUrl: string | null;
		remotePmtilesUrl: string | null;
		remoteRasterUrl: string | null;
		remoteVectorUrl: string | null;
		remoteTiles3dUrl: string | null;
		remoteWmtsUrl: string | null;
		remoteFeatureServiceUrl: string | null;
		remoteArcGisUrl: string | null;
		remoteStacUrl: string | null;
		remoteCswUrl: string | null;
		pendingTileUrl: string | null;
	}

	let {
		showDataEntry = $bindable(),
		dropFile = $bindable(),
		showDialogType = $bindable(),
		remoteGeoZarrUrl = $bindable(),
		remotePmtilesUrl = $bindable(),
		remoteRasterUrl = $bindable(),
		remoteVectorUrl = $bindable(),
		remoteTiles3dUrl = $bindable(),
		remoteWmtsUrl = $bindable(),
		remoteFeatureServiceUrl = $bindable(),
		remoteArcGisUrl = $bindable(),
		remoteStacUrl = $bindable(),
		remoteCswUrl = $bindable(),
		pendingTileUrl = $bindable()
	}: Props = $props();

	// export let mapBearing: number;
	let filterDataEntries = $state<MorivisLayerEntry[]>([]);

	let searchWord = $state<string>(''); // 検索ワード
	let showAddedData = $state<boolean>(false); // 追加済みデータの表示切替
	const searchShortcutKeywords = ['森林', '地形', '背景地図', '気象', 'ハザード', 'DEM', '建物'];

	// 文字種を判定して優先度を返す
	const getCharPriority = (str: string): number => {
		const firstChar = str.charAt(0);
		if (/[\u4E00-\u9FFF]/.test(firstChar)) return 0; // 漢字
		if (/[\u30A0-\u30FF]/.test(firstChar)) return 1; // カタカナ
		if (/[\u3040-\u309F]/.test(firstChar)) return 2; // ひらがな
		if (/[A-Za-z]/.test(firstChar)) return 3; // 英語
		if (/[0-9]/.test(firstChar)) return 4; // 数字
		return 5;
	};

	const collator = new Intl.Collator('ja', { sensitivity: 'base' });

	$effect(() => {
		let results = [...geoDataEntries];

		// 検索ワードでフィルタリング（Fuse.jsを使用）
		if (searchWord) {
			const result = layerDataFuse.search(encode(searchWord));
			results = result.map((item) => item.item);
		}

		// 追加済みデータの非表示
		if (!showAddedData) {
			results = results.filter((data) => !$activeLayerIdsStore.includes(data.id));
		}

		// 五十音順でソート（森林文化アカデミー優先 → 岐阜県 → 漢字 → カタカナ → 英語 → 数字）
		filterDataEntries = [...results].sort((a, b) => {
			const locationA = a.metaData.location || '';
			const locationB = b.metaData.location || '';

			// locationの優先度を取得
			const getLocationPriority = (location: string): number => {
				if (location.includes('森林文化アカデミー')) return 0;
				if (location.includes('岐阜県')) return 1;
				return 2;
			};

			const locationPriorityA = getLocationPriority(locationA);
			const locationPriorityB = getLocationPriority(locationB);

			// locationの優先度でソート
			if (locationPriorityA !== locationPriorityB) return locationPriorityA - locationPriorityB;

			// 文字種の優先度でソート
			const priorityA = getCharPriority(a.metaData.name);
			const priorityB = getCharPriority(b.metaData.name);
			if (priorityA !== priorityB) return priorityA - priorityB;

			// 同じ文字種内では五十音順
			return collator.compare(a.metaData.name, b.metaData.name);
		});

		if (!import.meta.env.PROD) {
			console.log('debug:Filtered Data Entries:', results);
		}
	});

	let gridHeight = $state<number>(0);
	let gridWidth = $state<number>(0);
	let rowColumns = $state<number>(2); // グリッドの列数
	let itemHeight = $state<number>(450); // item Height + grid margin & padding
	let itemWidth = $state<number>(300); // item Height + grid margin & padding
	let listContainer = $state<HTMLDivElement | null>(null);
	let hasScrolledCatalog = $state(false);
	let isShowDataMenuInitialized = $state(false);

	$effect(() => {
		if (gridWidth > itemWidth * 2) {
			// 2列分の幅がある場合のみ再計算
			rowColumns = Math.floor(gridWidth / itemWidth);
			if (rowColumns < 2) {
				rowColumns = 2; // 計算結果が2未満になった場合も2を維持
			}
		} else {
			rowColumns = 2; // 幅が足りない場合は最低2列を維持
		}
	});

	let options = $state.raw<
		{
			key: string;
			name: string;
		}[]
	>([
		{ key: 'system', name: 'アプリ内' },
		{ key: 'user', name: 'アップロード' }
	]);

	let selected = $state<string>('system');

	// カタログを開いたらスタイル編集を終了し、閉じたら検索・プレビューをリセットする。
	showDataMenu.subscribe((value) => {
		if (value) {
			isStyleEdit.set(false);
		}

		if (!isShowDataMenuInitialized) {
			isShowDataMenuInitialized = true;
			return;
		}

		if (!value) {
			selected = 'system';
			showDataEntry = null;
			searchWord = '';
			hasScrolledCatalog = false;
		}
	});

	$effect(() => {
		if (!listContainer || selected !== 'system' || filterDataEntries.length === 0) {
			hasScrolledCatalog = false;
			return;
		}

		const scrollElement = listContainer.querySelector('.virtual-list-wrapper');
		if (!(scrollElement instanceof HTMLElement)) {
			hasScrolledCatalog = false;
			return;
		}

		const handleScroll = () => {
			hasScrolledCatalog = scrollElement.scrollTop > 46;
		};

		handleScroll();
		scrollElement.addEventListener('scroll', handleScroll, { passive: true });

		return () => {
			scrollElement.removeEventListener('scroll', handleScroll);
		};
	});
</script>

{#if $showDataMenu}
	<div
		transition:scale={{ duration: 300, start: !$isMobile ? 0.9 : 1.0 }}
		class="bg-main absolute bottom-0 flex h-full w-full flex-col overflow-hidden p-2 transition-opacity duration-200 lg:pl-[100px] {showDataEntry
			? 'pointer-events-none opacity-0'
			: 'opacity-100'}"
		style="padding-top: env(safe-area-inset-top);"
	>
		<!-- <button
		class="hover:text-accent bg-base pointer-events-auto absolute left-4 top-4 grid cursor-pointer place-items-center rounded-full p-2 transition-all duration-150 max-lg:hidden"
		onclick={() => {
			showDataMenu.set(false);
		}}
	>
		<Icon icon={ICONS.back} class="h-7 w-7" />
	</button> -->
		<div
			class="flex grow items-center justify-between gap-4 p-2 max-lg:absolute max-lg:top-2 max-lg:left-0 max-lg:z-10 max-lg:w-full max-lg:px-2 lg:mt-3"
			style="padding-top: env(safe-area-inset-top);"
		>
			<div class="flex items-center gap-2 text-base max-lg:hidden">
				<MaterialSymbolsDataSaverOnRoundedIcon class="h-10 w-10" />
				<span class="text-lg select-none">データカタログ</span>
			</div>

			{#if selected === 'system'}
				<div
					class="border-sub relative flex w-full rounded-full border bg-black px-4 lg:max-w-[400px]"
				>
					<input
						class="c-search-form tex grid w-full text-left text-base"
						type="text"
						placeholder="検索"
						bind:value={searchWord}
					/>
					{#if searchWord}
						<button
							onclick={() => (searchWord = '')}
							disabled={!searchWord}
							class="absolute top-[5px] right-2 grid cursor-pointer place-items-center"
						>
							<UiCloseIcon class="h-8 w-8 text-gray-400" />
						</button>
					{/if}
				</div>
			{/if}

			<div class="w-[300px] shrink-0 max-lg:hidden">
				<HorizontalSelectBox bind:group={selected} bind:options />
			</div>
		</div>
		{#if selected === 'system'}
			<div
				class="absolute top-14 z-20 flex w-full grow items-start justify-between gap-4 p-2 transition-colors duration-200 max-lg:hidden {hasScrolledCatalog
					? 'bg-main'
					: 'bg-transparent'}"
			>
				<!-- <div>
					<Switch label="追加済みデータの表示" bind:value={showAddedData} />
				</div> -->
				<div class="flex w-full grow items-center gap-2 overflow-x-auto p-2 max-lg:hidden">
					<button
						onclick={() => (searchWord = '')}
						class="shrink-0 cursor-pointer rounded-full px-3 py-1 text-base text-sm transition-colors {!searchWord
							? 'bg-main-accent'
							: 'bg-sub'}">全て</button
					>
					{#each searchShortcutKeywords as keyword (keyword)}
						<button
							onclick={() => (searchWord = keyword)}
							class="shrink-0 cursor-pointer rounded-full px-3 py-1 text-base text-sm transition-colors {searchWord ===
							keyword
								? 'bg-main-accent'
								: 'bg-sub'}">{keyword}</button
						>
					{/each}
				</div>
			</div>
		{/if}

		{#if selected === 'system'}
			{#if filterDataEntries.length}
				<div
					class="c-list h-full"
					bind:this={listContainer}
					bind:clientHeight={gridHeight}
					bind:clientWidth={gridWidth}
				>
					<VirtualList
						width="100%"
						height="100%"
						itemCount={filterDataEntries.length / rowColumns + 1}
						itemSize={itemHeight}
					>
						<div slot="item" let:index let:style {style}>
							<div class="h-16 w-full lg:hidden"><!-- スマホ表示スペース --></div>
							<div class="h-16 w-full max-lg:hidden"></div>
							<!-- PC表示スペース -->
							<div
								class="grid max-lg:gap-[5px] lg:gap-3"
								style="--grid-columns: {rowColumns}; grid-template-columns: repeat(var(--grid-columns), minmax({!$isMobile
									? 256
									: 100}px, 1fr));"
							>
								{#each Array(rowColumns) as _, i (`catalog-column-${i}`)}
									{#if filterDataEntries[index * rowColumns + i]}
										{@const itemIndex = index * rowColumns + i}
										{@const isTopEdge = itemIndex < rowColumns}
										{@const isLeftEdge = itemIndex % rowColumns === 0}
										{@const isRightEdge = itemIndex % rowColumns === rowColumns - 1}
										<DataSlot
											dataEntry={filterDataEntries[itemIndex]}
											bind:showDataEntry
											bind:itemHeight
											index={itemIndex}
											{isLeftEdge}
											{isRightEdge}
											{isTopEdge}
										/>
									{/if}
								{/each}
							</div>
						</div>
					</VirtualList>
					<div
						class="c-bg-fog-bottom pointer-events-none absolute bottom-0 z-10 h-[200px] w-full"
					></div>
				</div>
			{/if}
			{#if filterDataEntries.length === 0}
				<div class="flex h-full w-full justify-center items-center">
					<div class="flex flex-col items-center gap-4">
						<StreamlineSadFaceIcon class="h-16 w-16 text-base opacity-95" />
						<span class="text-2xl text-base">データが見つかりません</span>
					</div>
				</div>
			{/if}
		{/if}
		{#if selected === 'user'}
			<UploadPane
				bind:showDataEntry
				bind:dropFile
				bind:showDialogType
				bind:remoteGeoZarrUrl
				bind:remotePmtilesUrl
				bind:remoteRasterUrl
				bind:remoteVectorUrl
				bind:remoteTiles3dUrl
				bind:remoteWmtsUrl
				bind:remoteFeatureServiceUrl
				bind:remoteArcGisUrl
				bind:remoteStacUrl
				bind:remoteCswUrl
				bind:pendingTileUrl
			/>
		{/if}
	</div>

	<!-- モバイル用アップロードボタン -->
	{#if $isMobile}
		<div>
			<label
				transition:scale={{ duration: 200 }}
				class="absolute right-6 bg-accent grid cursor-pointer place-items-center rounded-full p-2 text-white shadow-2xl"
				style="bottom: calc(90px + env(safe-area-inset-bottom));"
			>
				<MaterialSymbolsAddIcon class=" h-8 w-8" />
				<span class="sr-only">ファイルをアップロード</span>
				<input
					type="file"
					multiple
					accept={mobileFileAccept}
					class="hidden"
					onchange={(event) => {
						const input = event.currentTarget;
						if (!input.files?.length) return;
						dropFile = Array.from(input.files);
						input.value = '';
					}}
				/>
			</label>
		</div>
	{/if}
{/if}

<style>
	.c-list:global(.virtual-list-wrapper) {
		height: 100%;
	}

	:global(.virtual-list-wrapper) {
		/* スクロールバー */
		/* -webkit-overflow-scrolling: touch;
		scrollbar-gutter: stable; */

		-ms-overflow-style: none;
		scrollbar-width: none;

		&::-webkit-scrollbar {
			display: none;
		}
	}

	:global(.virtual-list-wrapper::-webkit-scrollbar) {
		width: 5px;
		height: 5px;
	}

	@media (width < 768px) {
		:global(.virtual-list-wrapper) {
			/* スクロールバー */
			-ms-overflow-style: none;
			scrollbar-width: none;

			&::-webkit-scrollbar {
				display: none;
			}
		}
	}

	:global(.virtual-list-wrapper::-webkit-scrollbar-track) {
		background: transparent;
	}

	:global(.virtual-list-wrapper::-webkit-scrollbar-thumb) {
		background: var(--color-accent);
		border-radius: 9999px;
	}

	/* 検索ボックスのスタイル */
	.c-search-form {
		appearance: none;
		background-color: transparent;
		padding: 0.5rem;
	}
	.c-search-form:focus {
		outline: var(--outline-color);
	}
</style>
