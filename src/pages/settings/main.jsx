
import { useState, useEffect } from 'react';
import { useAuth } from '../../lib/AuthContext'
import { supabase } from '../../lib/supabase'

import loadSettings from '../../lib/load-settings.ts';
import settingsConfig from './config/settings-config.js';

import settingsFinders from './per-setting-functions/settings-finders.js';
import settingsValidators from './per-setting-functions/settings-validators.js';
import settingsAppliers from './per-setting-functions/settings-appliers.js';

import SettingsHero from './SettingsHero';
import SettingsTabBar from './SettingsTabBar';
import SettingsOptions from './SettingsOptions';


function applySettings (settings) {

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

export default function Settings () {
	
	const { session } = useAuth();

	const [status, setStatus] = useState("loading");
	const [error, setError] = useState("");

	const [currentTab, setCurrentTab] = useState("all");
	const [settingsData, setSettingsData] = useState(null);

	// Array of ["id", "value"] for settings
	const [unsavedSettings, setUnsavedSettings] = useState([]);

	useEffect(() => {

		let canceled = false;

		loadSettings(session)
			.then(data => {
				if (canceled) return;
				setSettingsData(data);
				setStatus("loaded");
			})
			.catch(e => {
				if (canceled) return;
				setError(e.message || e.toString());
				setStatus("error");
			})

		return () => { canceled = true; };

	}, [session])

	

	const _changeSetting = (settingId, value) =>
		changeSetting({
			settingId, value, settingsConfig, settingsData, unsavedSettings, setUnsavedSettings,
			validatorData: { session, supabase, },
		});

	const optionsData = {
		session,
		currentTab,
		settingsConfig,
		settingsData: { ...settingsData, ...Object.fromEntries(unsavedSettings) },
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
				
				{status === "loading" && <LoadingOptionsMessage />}
				{status === "error" && <LoadingError message={error}/>}
				{unsavedSettings.length > 0 && <p>unsaved settings</p>}
				{status === "loaded" && <SettingsOptions data={optionsData}/>}
				
				
			</div>
		</main>

	)

}