/*
 Utilities to parse multidimensional NetCDF-like data and provide 2D slices
 for heatmap rendering. This is a lightweight adapter that expects data to
 already be extracted from a .nc file (e.g., via netcdfjs), and shaped into
 arrays.

 Expected input structure (normalized):
 {
   rows: number,                    // grid row count
   cols: number,                    // grid col count
   lonMin: number, lonMax: number,  // degrees
   latMin: number, latMax: number,  // degrees
   heights: number[] | undefined,   // optional height levels
   times: number[] | undefined,     // optional unix ms timestamps
   values: number[][][] | number[][][][], // shape: [time][height][row][col] (flexible)
   globalMin?: number,
   globalMax?: number
 }

 Accessors:
 - sliceByTimeHeight: returns { grid, min, max, timeIndex, heightIndex }
 - computeGlobalRange
 - buildExtent

 If only one dimension exists among time/height, pass as a length-1 array or omit the extra dimension.
*/

export function isDefined(value) {
	return value !== undefined && value !== null;
}

export function inferShape(values) {
	// Detect dimensions depth based on nesting
	let depth = 0;
	let cursor = values;
	while (Array.isArray(cursor)) {
		depth += 1;
		cursor = cursor[0];
		if (depth > 5) break;
	}
	return depth; // 2D..4D typical
}

export function getSlice(data, timeIndex, heightIndex) {
	const depth = inferShape(data.values);
	if (depth === 4) {
		return data.values[timeIndex][heightIndex];
	}
	if (depth === 3) {
		// If only time OR height exists, pick the available dim
		if (Array.isArray(data.times) && data.times.length > 1) {
			return data.values[timeIndex];
		}
		return data.values[heightIndex];
	}
	if (depth === 2) {
		return data.values;
	}
	throw new Error('Unsupported values dimensionality');
}

export function computeRange2D(grid) {
	let min = Number.POSITIVE_INFINITY;
	let max = Number.NEGATIVE_INFINITY;
	for (let r = 0; r < grid.length; r += 1) {
		for (let c = 0; c < grid[r].length; c += 1) {
			const v = grid[r][c];
			if (Number.isFinite(v)) {
				if (v < min) min = v;
				if (v > max) max = v;
			}
		}
	}
	if (min === Number.POSITIVE_INFINITY) min = 0;
	if (max === Number.NEGATIVE_INFINITY) max = 1;
	return { min, max };
}

export function computeGlobalRange(data) {
	if (isDefined(data.globalMin) && isDefined(data.globalMax)) {
		return { min: data.globalMin, max: data.globalMax };
	}
	const depth = inferShape(data.values);
	let min = Number.POSITIVE_INFINITY;
	let max = Number.NEGATIVE_INFINITY;
	if (depth === 2) {
		const range = computeRange2D(data.values);
		min = Math.min(min, range.min);
		max = Math.max(max, range.max);
	} else if (depth === 3) {
		for (let i = 0; i < data.values.length; i += 1) {
			const range = computeRange2D(data.values[i]);
			min = Math.min(min, range.min);
			max = Math.max(max, range.max);
		}
	} else if (depth === 4) {
		for (let t = 0; t < data.values.length; t += 1) {
			for (let h = 0; h < data.values[t].length; h += 1) {
				const range = computeRange2D(data.values[t][h]);
				min = Math.min(min, range.min);
				max = Math.max(max, range.max);
			}
		}
	} else {
		throw new Error('Unsupported values dimensionality');
	}
	if (min === Number.POSITIVE_INFINITY) min = 0;
	if (max === Number.NEGATIVE_INFINITY) max = 1;
	return { min, max };
}

export function buildExtent(data) {
	return {
		west: data.lonMin,
		south: data.latMin,
		east: data.lonMax,
		north: data.latMax,
	};
}

export function sliceByTimeHeight(data, opts = {}) {
	const timeIndex = Math.max(0, Math.min((opts.timeIndex ?? 0), Math.max(0, (data.times?.length || 1) - 1)));
	const heightIndex = Math.max(0, Math.min((opts.heightIndex ?? 0), Math.max(0, (data.heights?.length || 1) - 1)));
	const grid = getSlice(data, timeIndex, heightIndex);
	const range = computeRange2D(grid);
	return {
		grid,
		min: range.min,
		max: range.max,
		timeIndex,
		heightIndex,
	};
}

export function buildMockNcData(rows, cols, options = {}) {
	const lonMin = options.lonMin ?? 100;
	const lonMax = options.lonMax ?? 110;
	const latMin = options.latMin ?? 20;
	const latMax = options.latMax ?? 30;
	const times = options.times ?? [Date.now(), Date.now() + 3600_000];
	const heights = options.heights ?? [0, 500, 1000];

	const values = [];
	for (let t = 0; t < times.length; t += 1) {
		const byH = [];
		for (let h = 0; h < heights.length; h += 1) {
			const grid = [];
			for (let r = 0; r < rows; r += 1) {
				const row = [];
				for (let c = 0; c < cols; c += 1) {
					// Simple gradient pattern for demo
					const v = Math.sin((r / rows) * Math.PI) * Math.cos((c / cols) * Math.PI) * (h + 1) * (1 + (t * 0.2));
					row.push(v);
				}
				grid.push(row);
			}
			byH.push(grid);
		}
		values.push(byH);
	}
	const { min, max } = (function () {
		let mn = Number.POSITIVE_INFINITY;
		let mx = Number.NEGATIVE_INFINITY;
		for (let t = 0; t < values.length; t += 1) {
			for (let h = 0; h < values[t].length; h += 1) {
				const range = computeRange2D(values[t][h]);
				mn = Math.min(mn, range.min);
				mx = Math.max(mx, range.max);
			}
		}
		return { min: mn, max: mx };
	})();

 	return {
 		rows,
 		cols,
 		lonMin,
 		lonMax,
 		latMin,
 		latMax,
 		times,
 		heights,
 		values,
 		globalMin: min,
 		globalMax: max,
 	};
}

