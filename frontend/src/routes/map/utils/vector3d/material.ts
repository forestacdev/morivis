import type { Vector3DEntry } from '$routes/map/data/types/model';
import {
	createPointCloudMaterial,
	updatePointCloudMaterial
} from '$routes/map/utils/pointcloud/material';
import { resolveMeshShadingUniforms } from '$routes/map/utils/three/model-shading';
import type { CustomRenderMethodInput, RendererProjectionData } from 'maplibre-gl';
import { DoubleSide, FrontSide, type RawShaderMaterial, Vector4 } from 'three';
import { hexToRgba, isHexColor } from './color';
import type { VectorPart } from './geometry';

export const getVectorPartColor = (
	entry: Vector3DEntry,
	part: Pick<VectorPart, 'kind' | 'properties'>
) => {
	const value = entry.style.colorProperty
		? part.properties?.[entry.style.colorProperty]
		: undefined;
	if (part.kind === 'outline' && entry.style.outline?.color) {
		return hexToRgba(entry.style.outline.color, 220);
	}
	const alpha = part.kind === 'line' || part.kind === 'outline'
		? 220
		: entry.format.type === 'geoarrow' && part.kind === 'fill'
		? 96
		: 180;
	return hexToRgba(isHexColor(value) ? value : entry.style.color, alpha);
};

export const createVectorMaterial = (
	shader: CustomRenderMethodInput['shaderData'],
	kind: VectorPart['kind'],
	modelView = false
) => {
	const material = createPointCloudMaterial(shader);
	const isLine = kind === 'line' || kind === 'outline';
	const position = modelView ? 'position.xzy' : 'position';
	const otherPosition = modelView ? 'otherPosition.xzy' : 'otherPosition';
	const shading = resolveMeshShadingUniforms({});
	material.uniforms.heightOffset = { value: 0 };
	material.uniforms.tileMeters = { value: 1 };
	material.uniforms.lightDirection = { value: shading.lightDirection };
	material.uniforms.ambientStrength = { value: 1 };
	material.uniforms.shadeStrength = { value: 0 };
	material.uniforms.rgba = { value: new Vector4() };
	material.uniforms.stroke = { value: 220 / 255 };
	material.vertexShader = `
		precision highp float;
		${shader.define}
		${shader.vertexShaderPrelude}
		in vec3 position;
		in vec3 otherPosition;
		in vec2 corner;
		uniform vec2 viewport;
		uniform float pointSize;
		uniform float heightOffset;
		uniform float tileMeters;
		out vec3 surfacePosition;
		out vec2 uv;
		out float horizon;
		void main() {
			uv = corner;
			vec3 p = ${position};
			${isLine ? `p = mix(${position}, ${otherPosition}, (corner.x + 1.0) * 0.5);` : ''}
			p.z += heightOffset;
			surfacePosition = vec3(p.x * tileMeters, p.z, p.y * tileMeters);
			gl_Position = projectTileFor3D(p.xy, p.z);
			horizon = 1.0;
			#ifdef GLOBE
				vec3 sphere = projectToSphere(p.xy) * (1.0 + p.z / GLOBE_RADIUS);
				horizon = mix(1.0, 1.0 - globeComputeClippingZ(sphere), u_projection_transition);
			#endif
			${
		kind === 'point' ? 'gl_Position.xy += corner * 4.0 * 2.0 / viewport * gl_Position.w;' : ''
	}
			${
		isLine
			? `
				vec3 start = ${position};
				vec3 end = ${otherPosition};
				vec4 a = projectTileFor3D(start.xy, start.z + heightOffset);
				vec4 b = projectTileFor3D(end.xy, end.z + heightOffset);
				vec2 direction = (b.xy / max(b.w, 0.000001) - a.xy / max(a.w, 0.000001)) * viewport;
				vec2 normal = vec2(-direction.y, direction.x) / max(length(direction), 0.000001);
				gl_Position.xy += normal * corner.y * pointSize / viewport * gl_Position.w;
			`
			: ''
	}
		}
	`;
	material.fragmentShader = `
		precision highp float;
		uniform vec4 rgba;
		uniform float opacity;
		uniform float stroke;
		uniform vec3 lightDirection;
		uniform float ambientStrength;
		uniform float shadeStrength;
		in vec3 surfacePosition;
		in vec2 uv;
		in float horizon;
		out vec4 outColor;
		void main() {
			if (horizon < 0.0 || opacity <= 0.0) discard;
			float alpha = rgba.a;
			${
		kind === 'point'
			? 'float radius = length(uv); if (radius > 1.0) discard; if (radius > 0.75) alpha = stroke;'
			: ''
	}
			float shade = 1.0;
			${
		kind === 'fill'
			? `
				// 地理座標と高さをメートルに揃えた面から法線を求める。
				vec3 normal = cross(dFdx(surfacePosition), dFdy(surfacePosition));
				float normalLength = length(normal);
				if (shadeStrength > 0.0 && normalLength > 0.000001) {
					float diffuse = max(dot(normal / normalLength, lightDirection), 0.0);
					shade = clamp(ambientStrength + diffuse * shadeStrength, 0.0, 1.0);
				} else { shade = ambientStrength; }
			`
			: ''
	}
			outColor = vec4(rgba.rgb * shade, alpha * opacity);
		}
	`;
	return material;
};

export const updateVectorMaterial = (
	material: RawShaderMaterial,
	projection: RendererProjectionData,
	entry: Vector3DEntry,
	part: VectorPart,
	width: number,
	height: number
) => {
	const lineWidth = part.kind === 'outline' && entry.style.outline?.width !== undefined
		? entry.style.outline.width
		: entry.format.geometryType === 'LineString'
				|| entry.format.type === 'geoarrow'
					&& (part.kind === 'line' || part.kind === 'outline')
		? 2
		: 1;
	updatePointCloudMaterial(
		material,
		projection,
		{ type: 'point-cloud', opacity: entry.style.opacity, pointSize: lineWidth },
		width,
		height
	);
	material.uniforms.rgba.value.fromArray(
		getVectorPartColor(entry, part).map(value => value / 255)
	);
	material.depthTest = entry.style.showThroughTerrain === undefined
		? entry.format.type === 'geojson-3d' && entry.format.geometryType === 'Polygon'
		: !entry.style.showThroughTerrain;
	material.wireframe = part.kind === 'fill' && (entry.style.wireframe ?? false);
	const side = part.kind === 'fill' && entry.style.faceSide !== 'double' ? FrontSide : DoubleSide;
	if (material.side !== side) {
		material.side = side;
		material.needsUpdate = true;
	}
	material.uniforms.heightOffset.value = entry.style.heightOffset ?? 0;
	// タイル中心緯度の地上距離へ換算。陰影計算用で、投影位置には掛けない。
	const mercatorY = (part.tile.y + 0.5) / 2 ** part.tile.z;
	material.uniforms.tileMeters.value = 40075016.68557849
		/ Math.cosh(Math.PI * (1 - 2 * mercatorY)) / (2 ** part.tile.z * 8192);
	const shading = resolveMeshShadingUniforms(
		part.kind === 'fill' && !material.wireframe ? entry.style : {}
	);
	material.uniforms.ambientStrength.value = shading.ambientStrength;
	material.uniforms.shadeStrength.value = shading.shadeStrength;
	material.uniforms.lightDirection.value.copy(shading.lightDirection);
	material.polygonOffset = part.kind === 'fill';
	material.polygonOffsetFactor = 1;
	material.polygonOffsetUnits = 1;
};
