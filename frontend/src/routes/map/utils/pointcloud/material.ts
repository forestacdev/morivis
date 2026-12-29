import type { PointCloudStyle } from '$routes/map/data/types/model';
import type { CustomRenderMethodInput, RendererProjectionData } from 'maplibre-gl';
import { DoubleSide, GLSL3, Matrix4, RawShaderMaterial, Vector2, Vector4 } from 'three';

export const createPointCloudMaterial = (shader: CustomRenderMethodInput['shaderData']) =>
	new RawShaderMaterial({
		glslVersion: GLSL3,
		vertexShader: `
		precision highp float;
		${shader.define}
		${shader.vertexShaderPrelude}
		in vec3 position;
		in vec3 pointPosition;
		in vec4 pointColor;
		uniform vec2 viewport;
		uniform float pointSize;
		uniform float opacity;
		out vec2 pointUV;
		out vec4 pointRGBA;
		void main() {
			pointUV = position.xy;
			pointRGBA = vec4(pointColor.rgb, pointColor.a * opacity);
			gl_Position = projectTileFor3D(pointPosition.xy, pointPosition.z);
			#ifdef GLOBE
				// 3D投影は深度を保持するので、地球の裏側の除外は別に行う。
				vec3 sphere = projectToSphere(pointPosition.xy) * (1.0 + pointPosition.z / GLOBE_RADIUS);
				if (u_projection_transition > 0.0 && globeComputeClippingZ(sphere) > 1.0) {
					gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
				}
			#endif
			// pointSizeは従来どおりCSSピクセルでの半径。gl_PointSizeの機種依存上限を使わない。
			gl_Position.xy += position.xy * pointSize * 2.0 / viewport * gl_Position.w;
		}
	`,
		fragmentShader: `
		precision highp float;
		in vec2 pointUV;
		in vec4 pointRGBA;
		out vec4 outColor;
		void main() {
			if (dot(pointUV, pointUV) > 1.0 || pointRGBA.a <= 0.0) discard;
			outColor = pointRGBA;
		}
	`,
		uniforms: {
			u_projection_matrix: { value: new Matrix4() },
			u_projection_fallback_matrix: { value: new Matrix4() },
			u_projection_tile_mercator_coords: { value: new Vector4() },
			u_projection_clipping_plane: { value: new Vector4() },
			u_projection_transition: { value: 0 },
			viewport: { value: new Vector2(1, 1) },
			pointSize: { value: 1 },
			opacity: { value: 1 }
		},
		transparent: true,
		depthTest: true,
		depthWrite: false,
		side: DoubleSide,
		forceSinglePass: true,
		toneMapped: false
	});

export const updatePointCloudMaterial = (
	material: RawShaderMaterial,
	projection: RendererProjectionData,
	style: PointCloudStyle,
	width: number,
	height: number
) => {
	const uniforms = material.uniforms;
	uniforms.u_projection_matrix.value.fromArray(projection.mainMatrix);
	uniforms.u_projection_fallback_matrix.value.fromArray(projection.fallbackMatrix);
	uniforms.u_projection_tile_mercator_coords.value.fromArray(projection.tileMercatorCoords);
	uniforms.u_projection_clipping_plane.value.fromArray(projection.clippingPlane);
	uniforms.u_projection_transition.value = projection.projectionTransition;
	uniforms.viewport.value.set(Math.max(1, width), Math.max(1, height));
	uniforms.pointSize.value = Math.max(0, style.pointSize ?? 1);
	uniforms.opacity.value = style.opacity;
};
