<script lang="ts">
	import Svg from '../../Svg.svelte';
	import type { IconProps } from '../../types';
	// svelte-ignore custom_element_props_identifier
	let props: IconProps = $props();
</script>

<Svg {...props} viewBox="0 0 24 24" aspectRatio={1}>
	<g
		fill="none"
		stroke="currentColor"
		stroke-linecap="round"
		stroke-linejoin="round"
		stroke-width="1.8"
	>
		<path d="M8 10V7a4 4 0 0 1 8 0v3" />
		<rect x="5" y="10" width="14" height="11" rx="2" />
		<path d="M12 15v2" />
	</g>
	<circle cx="12" cy="14.5" r="1.2" fill="currentColor" />
</Svg>
