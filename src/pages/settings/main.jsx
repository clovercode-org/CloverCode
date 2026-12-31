
import { useState, useEffect } from 'react';
import { useAuth } from '../../lib/AuthContext'
import { supabase } from '../../lib/supabase'

import loadSettings from '../../lib/load-settings.ts';
import saveSettings from '../../lib/save-settings.ts';
import settingsConfig from './config/settings-config.js';

import settingsFinders from './per-setting-functions/settings-finders.js';
import settingsValidators from './per-setting-functions/settings-validators.js';
import settingsAppliers from './per-setting-functions/settings-appliers.js';

import SettingsHero from './SettingsHero';
import SettingsTabBar from './SettingsTabBar';
import SettingsOptions from './SettingsOptions';

function applySettings (data) {

	const promises = [];

	for (const i in data.settings) {
		
		if (data.previousSettings[i] === data.settings[i]) continue;

		const validatorData = {...data.validatorData, value: data.settings[i]}

		let p = Promise.resolve();

		if (settingsValidators[i]) p = p.then(() => settingsValidators[i](validatorData));

		p = p.then(() => settingsAppliers[i](validatorData));

		promises.push(p);
	}

	return Promise.all(promises);
}

function validateSetting (data) {
	const { settingId, value, settingsConfig } = data;

	const allowed = settingsConfig.settings.filter(x => x.id === settingId)[0].allowedValues;

	if (allowed.length > 0 && !allowed.includes(value)) return Promise.reject("Disallowed value");

	const dat = { ...data.validatorData, value };

	if (settingsValidators[settingId]) return settingsValidators[settingId](dat);

	return Promise.resolve(data);
}

function changeSetting (data) {
	return validateSetting(data)
		.then(_ => {
			const { settingId, value, settingsData, unsavedSettings, setUnsavedSettings } = data;

			setUnsavedSettings(prev => {

				const filtered = prev.filter(x => x[0] !== settingId);

				if (settingsData[settingId] === value) return filtered;

				return [...filtered, [settingId, value]];
			});
		})
}

function LoadingOptionsMessage () {
	return (<p className="state-message">Loading settings…</p>);
}

function LoadingError ({ message }) {
	return (<p className="state-message">Error loading settings. { message } </p>)
}

function ActionBar ({ data }) {
	const { unsavedSettings, applySettings } = data;

	if (unsavedSettings.length === 0) return null;

	return (
		<div className="settings-action-bar">
			<p> You Have Unsaved Settings. </p>
			<button
				type="button"
				onClick={() => applySettings()}
			>
				Apply Changes
			</button>
		</div>
	);
}

export default function Settings () {
	
	const { session } = useAuth();

	const [status, setStatus] = useState("loading");
	const [error, setError] = useState("");

	const [currentTab, setCurrentTab] = useState("profile");
	const [settingsData, setSettingsData] = useState(null);

	// Array of ["id", "value"] for settings
	const [unsavedSettings, setUnsavedSettings] = useState([]);

	const getUnsavedSettings = _ => {return { ...settingsData, ...Object.fromEntries(unsavedSettings) }}

	function load (getCanceled) {
		setStatus("loading");
		setError("");
		setSettingsData(null);
		setUnsavedSettings([]);

		loadSettings(session)
			.then(data => {
				if (getCanceled()) return;
				setSettingsData(data);
				setStatus("loaded");
			})
			.catch(e => {
				if (getCanceled()) return;
				setError(e.message || e.toString());
				setStatus("error");
			})
	}

	useEffect(() => {

		let canceled = false;

		load(() => canceled);

		return () => { canceled = true; };
	}, [session])

	const _changeSetting = (settingId, value) => {
		const settings = { ...getUnsavedSettings(), [settingId]: value };

		return changeSetting({
				settingId, value, settingsConfig, settingsData, unsavedSettings, setUnsavedSettings,
				validatorData: { session, supabase, },
			})
			.then(() => _applySettings(settings))
			// .catch(e => console.error("Failed to change setting:", e));
	}

	const _applySettings = (settings = getUnsavedSettings()) => {

		
		return applySettings({
			previousSettings: settingsData,
			settings, settingsConfig,
			validatorData: { session, supabase, },
		})
		.then(_ => saveSettings(settings, session))
		.then(_ => load(_ => false));
	}

	const optionsData = {
		session,
		currentTab,
		settingsConfig,
		settingsData: getUnsavedSettings(),
		changeSetting: _changeSetting,
	}

	return (

		<main className="settings-container">
			
			<SettingsHero />

			<div className="settings-contents">
				<SettingsTabBar 
					currentTab={currentTab}
					setCurrentTab={setCurrentTab}
				/>

				<div className="settings-right-side">

					{/*<ActionBar data={{ unsavedSettings, applySettings: _applySettings }} />*/}
				
					{status === "loading" && <LoadingOptionsMessage />}
					{status === "error" && <LoadingError message={error}/>}
					
					{status === "loaded" && <SettingsOptions data={optionsData}/>}
				
				</div>
				
			</div>
		</main>

	)

}