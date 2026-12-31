
import { parse } from "jsonc-parser";
import text from "./settings-config.jsonc?raw";
import { avatarOptions, avatarUnlocks, isAvatarUnlocked, unlockHint } from '../../../lib/avatars'

const settingsConfig = parse(text);

// insert "all" tab
(() => {
	settingsConfig.tabs.unshift({
		id: "all",
		name: "All",
		children: [],
	})
})();

// checks
(() => {

	// Setting properties
	for (const i of settingsConfig.settings) {

		if (!i.id || typeof i.id !== "string") throw ("invalid id " + i.id);
		if (!i.name || typeof i.name !== "string") throw ("invalid name" + i.name);
		if (typeof i.description !== "string") throw ("invalid description" + i.description);
		if (!i.type || !settingsConfig.checks.allowedTypes.includes(i.type)) throw ("invalid type " + i.type);
		if (!i.allowedValues) throw ("invalid allowed values " + i.allowedValues);
		if (i.default != null && (i.allowedValues.length > 0 && !i.allowedValues.includes(i.default))) throw ("invalid default" + i.default);
	}

	// Duplicate ids
	const takenIds = new Set();

	for (const i of settingsConfig.settings) {
		if (takenIds.has(i.id)) throw ("duplicate id " + i.id);
		takenIds.add(i.id);
	}

	// Tabs
	const takenChildren = new Set();
	const availableChildren = settingsConfig.settings.map(x => x.id);

	for (const i of settingsConfig.tabs) {
		if (!i.id || typeof i.id !== "string") throw ("invalid id " + i.id);
		if (!i.name || typeof i.name !== "string") throw ("invalid name" + i.name);
		if (!i.children) throw ("invalid children" + i.children);

		for (const j of i.children) {
			if (takenChildren.has(j)) throw ("duplicate child" + j);
			if (!availableChildren.includes(j)) throw ("child not found" + j);

			takenChildren.add(j);
		}
	}
})();

// assemble defaults
(() => {
	let defaults = {};

	for (const i of settingsConfig.settings) defaults[i.id] = i.default;

	settingsConfig.defaults = defaults;
})();

// Go through and add allowed values for some things
(() => {

	let avatarSetting;

	for (const i of settingsConfig.settings) if (i.id === "avatar") avatarSetting = i;

	avatarSetting.allowedValues = avatarOptions;
	
	const shapeBases = ["leaf", "clover", "dino", "planet", "bird"];
	const colors = ['Blue', 'Red', 'Yellow', 'Green', 'Purple', 'Orange'];

	const structure = shapeBases.map((shape, i) => {
		return {
			id: shape,
			label: shape[0].toUpperCase() + shape.slice(1),
			image: "image:" + shape + colors[i],
			children: colors.map(color => shape + color),
		}
	})

	const evolutionFamilies = [
		{ base: 'hivemind', label: 'Hivemind', ids: ['buzzlet', 'bumblet', 'hivemind'] },
		{ base: 'tusker', label: 'Tusker', ids: ['grubling', 'grub', 'tusker'] },
		{ base: 'beautifly', label: 'Beautifly', ids: ['catterflee', 'podapillar', 'beautifly'] },
	];

	for (const i of evolutionFamilies) {
		structure.push({
			id: i.base,
			label: i.label,
			image: "image:" + i.base,
			children: i.ids,
		})
	}

	avatarSetting.structure = structure;
})();

// assign tabs
(() => {

	function getById(id) {
		const f = settingsConfig.settings.filter(x => x.id === id);
		if (f.length < 1) throw "invalid id";
		return f[0];
	}

	for (const tab of settingsConfig.tabs) {
		for (const id of tab.children) {
			getById(id).tab = tab.id;
		}
	}
})();

export default settingsConfig;

