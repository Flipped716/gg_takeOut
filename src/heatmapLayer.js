/*
 High-level heatmap wrapper for Cesium 1.131 using heatmap.js (h337).

 - Draws a heatmap onto an offscreen canvas via heatmap.js
 - Projects the canvas onto a Cesium rectangle using ImageMaterialProperty
 - Supports dynamic updates by feeding new 2D grid slices

 Requirements (runtime):
 - Cesium 1.131 available as global `Cesium`
 - heatmap.js available as ESM/CJS import 'heatmap.js' or global `h337`
*/

/* eslint-disable no-undef */

function resolveHeatmapLib() {
	if (typeof window !== 'undefined' && window.h337) {
		return window.h337;
	}
	try {
		// eslint-disable-next-line global-require, import/no-extraneous-dependencies
		return require('heatmap.js');
	} catch (err) {
		throw new Error('heatmap.js (h337) not found. Include it globally or install/import it.');
	}
}

export function computeHeatmapPointsFromGrid(grid, canvasWidth, canvasHeight, rowOrder) {
	const numRows = grid.length;
	const numCols = grid[0]?.length || 0;
	const cellWidth = canvasWidth / Math.max(1, numCols);
	const cellHeight = canvasHeight / Math.max(1, numRows);
	const points = [];

	for (let r = 0; r < numRows; r += 1) {
		for (let c = 0; c < numCols; c += 1) {
			const value = grid[r][c];
			if (Number.isFinite(value)) {
				const x = (c + 0.5) * cellWidth;
				const yIndex = rowOrder === 'north-to-south' ? r : (numRows - r - 1);
				const y = (yIndex + 0.5) * cellHeight;
				points.push({ x, y, value });
			}
		}
	}
	return points;
}

export class CesiumHeatmapLayer {
	constructor(viewer, extentDegrees, options = {}) {
		if (!viewer || !viewer.scene || typeof Cesium === 'undefined') {
			throw new Error('A valid Cesium Viewer with global Cesium is required.');
		}
		this.viewer = viewer;
		this.extent = extentDegrees; // { west, south, east, north }
		this.options = {
			canvasWidth: options.canvasWidth || 1024,
			canvasHeight: options.canvasHeight || 1024,
			radius: options.radius || 20,
			maxOpacity: options.maxOpacity !== undefined ? options.maxOpacity : 0.9,
			minOpacity: options.minOpacity !== undefined ? options.minOpacity : 0.0,
			blur: options.blur !== undefined ? options.blur : 0.85,
			gradient: options.gradient || undefined,
			rowOrder: options.rowOrder || 'south-to-north',
		};

		this._h337 = resolveHeatmapLib();
		this._container = this._createHiddenContainer(this.options.canvasWidth, this.options.canvasHeight);
		this._heatmap = this._h337.create({
			container: this._container,
			radius: this.options.radius,
			maxOpacity: this.options.maxOpacity,
			minOpacity: this.options.minOpacity,
			blur: this.options.blur,
			gradient: this.options.gradient,
		});
		this._heatmapCanvas = this._resolveHeatmapCanvas();

		const rectangle = Cesium.Rectangle.fromDegrees(
			this.extent.west,
			this.extent.south,
			this.extent.east,
			this.extent.north,
		);

		this.entity = this.viewer.entities.add({
			rectangle: {
				coordinates: rectangle,
				material: new Cesium.ImageMaterialProperty({
					image: this._heatmapCanvas,
					transparent: true,
				}),
			},
		});
	}

	_createHiddenContainer(width, height) {
		const container = document.createElement('div');
		container.style.position = 'absolute';
		container.style.left = '-10000px';
		container.style.top = '-10000px';
		container.style.width = `${width}px`;
		container.style.height = `${height}px`;
		container.style.overflow = 'hidden';
		// Append to body to ensure proper canvas allocation
		document.body.appendChild(container);
		return container;
	}

	_resolveHeatmapCanvas() {
		if (this._heatmap && this._heatmap._renderer && this._heatmap._renderer.canvas) {
			return this._heatmap._renderer.canvas;
		}
		if (this._heatmap && typeof this._heatmap._renderer?.getCanvas === 'function') {
			return this._heatmap._renderer.getCanvas();
		}
		const canvas = document.createElement('canvas');
		canvas.width = this.options.canvasWidth;
		canvas.height = this.options.canvasHeight;
		return canvas;
	}

	setGrid(grid, dataRange) {
		const { canvasWidth, canvasHeight, rowOrder } = this.options;
		const points = computeHeatmapPointsFromGrid(grid, canvasWidth, canvasHeight, rowOrder);
		const min = dataRange?.min !== undefined ? dataRange.min : undefined;
		const max = dataRange?.max !== undefined ? dataRange.max : undefined;
		this._heatmap.setData({
			min: min !== undefined ? min : 0,
			max: max !== undefined ? max : 1,
			data: points,
		});
		// Cesium reuses the canvas object, drawing has already updated pixels
	}

	setHeatmapData(points, min, max) {
		this._heatmap.setData({ min, max, data: points });
	}

	updateFromSlice(slice) {
		this.setGrid(slice.grid, { min: slice.min, max: slice.max });
	}

	destroy() {
		if (this.viewer && this.entity) {
			try { this.viewer.entities.remove(this.entity); } catch (e) { /* noop */ }
		}
		if (this._container && this._container.parentNode) {
			this._container.parentNode.removeChild(this._container);
		}
		this.viewer = undefined;
		this.entity = undefined;
		this._heatmap = undefined;
		this._heatmapCanvas = undefined;
		this._container = undefined;
	}
}

