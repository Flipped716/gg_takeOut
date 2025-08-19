<template>
	<div class="demo-wrapper">
		<div ref="cesiumContainer" class="viewer"></div>
		<div class="toolbar">
			<label>
				Time
				<input type="range" :min="0" :max="timeCount - 1" v-model.number="timeIndex" />
				<span>{{ timeIndex }}</span>
			</label>
			<label>
				Height
				<input type="range" :min="0" :max="heightCount - 1" v-model.number="heightIndex" />
				<span>{{ heightIndex }}</span>
			</label>
		</div>
	</div>
</template>

<script>
/* global Cesium */
import { CesiumHeatmapLayer } from './heatmapLayer';
import { sliceByTimeHeight, buildMockNcData, computeGlobalRange, buildExtent } from './ncDataHelper';

export default {
	name: 'ExampleCesiumHeatmap',
	data() {
		return {
			viewer: null,
			heatLayer: null,
			ncData: null,
			timeIndex: 0,
			heightIndex: 0,
			ready: false,
		};
	},
	computed: {
		timeCount() {
			return this.ncData?.times?.length || 1;
		},
		heightCount() {
			return this.ncData?.heights?.length || 1;
		},
	},
	watch: {
		timeIndex() { this.updateHeatmap(); },
		heightIndex() { this.updateHeatmap(); },
	},
	mounted() {
		this.initCesium();
		this.initDataAndLayer();
	},
	beforeDestroy() {
		if (this.heatLayer) this.heatLayer.destroy();
		if (this.viewer) this.viewer.destroy();
	},
	methods: {
		initCesium() {
			this.viewer = new Cesium.Viewer(this.$refs.cesiumContainer, {
				animation: false,
				timeline: false,
				baseLayerPicker: false,
				navigationHelpButton: false,
				geocoder: false,
				sceneModePicker: false,
			});
		},
		initDataAndLayer() {
			// Replace this with actual parsed NC data in real use
			this.ncData = buildMockNcData(120, 160, {
				lonMin: 100,
				lonMax: 115,
				latMin: 20,
				latMax: 32,
				times: [Date.now(), Date.now() + 3_600_000, Date.now() + 7_200_000],
				heights: [0, 500, 1000, 1500],
			});
			const extent = buildExtent(this.ncData);
			this.heatLayer = new CesiumHeatmapLayer(this.viewer, extent, {
				canvasWidth: 1024,
				canvasHeight: 1024,
				radius: 12,
				rowOrder: 'south-to-north',
			});

			// Zoom to extent
			const rectangle = Cesium.Rectangle.fromDegrees(extent.west, extent.south, extent.east, extent.north);
			this.viewer.camera.flyTo({ destination: rectangle });

			this.ready = true;
			this.updateHeatmap();
		},
		updateHeatmap() {
			if (!this.ready || !this.ncData || !this.heatLayer) return;
			const slice = sliceByTimeHeight(this.ncData, { timeIndex: this.timeIndex, heightIndex: this.heightIndex });
			// Optionally use global range for stable color scale
			const { min, max } = computeGlobalRange(this.ncData);
			this.heatLayer.setGrid(slice.grid, { min, max });
		},
	},
};
</script>

<style scoped>
.demo-wrapper {
	position: relative;
	width: 100%;
	height: 100%;
}
.viewer {
	position: absolute;
	left: 0;
	top: 0;
	right: 0;
	bottom: 0;
}
.toolbar {
	position: absolute;
	right: 12px;
	top: 12px;
	background: rgba(0,0,0,0.5);
	color: #fff;
	padding: 8px 10px;
	border-radius: 6px;
	display: grid;
	gap: 6px;
}
.toolbar label {
	display: grid;
	grid-template-columns: auto 1fr auto;
	align-items: center;
	gap: 8px;
}
input[type="range"] {
	width: 160px;
}
</style>

