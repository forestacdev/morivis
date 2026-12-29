<script lang="ts">
	import { slide } from 'svelte/transition';
	import Switch from '$routes/map/components/atoms/Switch.svelte';
	import RangeSlider from '$routes/map/components/atoms/RangeSlider.svelte';
	import { DEFAULT_MESH_SHADING, type MeshShadingStyle } from '$routes/map/data/types/model';
	let { shading = $bindable() }: { shading?: MeshShadingStyle } = $props();
</script>

<Switch
	label="陰影"
	bind:value={
		() => shading?.enabled ?? false,
		(enabled) => {
			shading = { ...DEFAULT_MESH_SHADING, ...shading, enabled };
		}
	}
/>
{#if shading?.enabled ?? false}
	<div transition:slide class="mb-4 flex w-full flex-col gap-2">
		<RangeSlider
			label="陰影強度"
			bind:value={
				() => shading?.shadeStrength ?? DEFAULT_MESH_SHADING.shadeStrength,
				(value) => {
					if (value !== undefined)
						shading = { ...DEFAULT_MESH_SHADING, ...shading, shadeStrength: value };
				}
			}
			min={0}
			max={1.5}
			step={0.05}
			icon="mdi:weather-sunny-alert"
		/>

		<RangeSlider
			label="環境光"
			bind:value={
				() => shading?.ambientStrength ?? DEFAULT_MESH_SHADING.ambientStrength,
				(value) => {
					if (value !== undefined)
						shading = { ...DEFAULT_MESH_SHADING, ...shading, ambientStrength: value };
				}
			}
			min={0}
			max={1}
			step={0.05}
			icon="mdi:lightbulb-on-outline"
		/>

		<RangeSlider
			label="光源の方位角 (°)"
			bind:value={
				() => shading?.azimuthDeg ?? DEFAULT_MESH_SHADING.azimuthDeg,
				(value) => {
					if (value !== undefined)
						shading = { ...DEFAULT_MESH_SHADING, ...shading, azimuthDeg: value };
				}
			}
			min={0}
			max={360}
			step={1}
			isInt
			icon="mdi:compass-outline"
		/>

		<RangeSlider
			label="光源の仰角 (°)"
			bind:value={
				() => shading?.elevationDeg ?? DEFAULT_MESH_SHADING.elevationDeg,
				(value) => {
					if (value !== undefined)
						shading = { ...DEFAULT_MESH_SHADING, ...shading, elevationDeg: value };
				}
			}
			min={0}
			max={90}
			step={1}
			isInt
			icon="mdi:weather-sunset-up"
		/>
	</div>
{/if}
