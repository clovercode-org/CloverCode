
import { useState, useEffect, useRef } from 'react';
import ProfileAvatar from '../../components/ProfileAvatar'

function getDisplayedSettings (settings, tab) {
	if (tab === "all") return settings;
	else return settings.filter(x => x.tab === tab);
}

function ErrorMessage ({ message, onAnimationEnd }) {
	if (!message) return null;
	return (<p className="settings-error" onAnimationEnd={onAnimationEnd}> {message} </p>);
}

function Description ({ setting }) {
	return (<p className="settings-description"> {setting.description} </p>);
}

function Popup({ open, onClose, children }) {
	const ref = useRef(null);

	useEffect(() => {
		const dialog = ref.current;
		if (open && !dialog.open) dialog.showModal();
		if (!open && dialog.open) dialog.close();
	}, [open]);

	return (
		<dialog ref={ref} onClose={onClose}>
			{children}
			<button onClick={onClose}>Close</button>
		</dialog>
	);
}

const optionSwitchers = (() => {

	return {
		selectInline (data) {

			const { setting, settingData, changeThisSetting, setError } = data;

			let value = settingData;

			function onClick (value) {
				changeThisSetting(value)
					.then(_ => setError(""))
					.catch(e => { setError(e.toString()) });
			}

			const buttons = [];

			for (const i of setting.allowedValues) {

				buttons.push(
					<button 
						className={"settings-button settings-select-inline" + (value === i ? " settings-button-active" : "")}
						onClick={() => onClick(i)}
						key={i}
					>
						{i}
					</button>
				)
			}

			const activeIndex = setting.allowedValues.indexOf(value);

			return (
				<div
					className="settings-option-switcher settings-select-inline"
					data-active-index={activeIndex}
					style={{
						"--option-count": setting.allowedValues.length,
						"--active-index": activeIndex
					}}
				>
					{ buttons }
				</div>
			)
		},
		shortText (data) {

			const { setting, settingData, changeThisSetting, setError } = data;

			function onSubmit (e) {
				e.preventDefault();
				const newValue = e.currentTarget.elements.settingValue.value;

				changeThisSetting(newValue)
					.then(_ => setError(""))
					.catch(e => { setError(e.toString()) });
			}

			const buttons = [];

			return (
				<form className="settings-short-text" onSubmit={onSubmit}>
					<input
						key={settingData}
						type="text"
						name="settingValue"
						defaultValue={settingData ?? ""}
						autoComplete="off"
						spellCheck="off"
						className="settings-short-text-input"
					/>
					<button type="submit" className="settings-button settings-input-button">Ok</button>
				</form>
			);
		},
		multiImageSelect (data) {

			const { setting, settingData, changeThisSetting, setError } = data;

			const [pickerOpen, setPickerOpen] = useState(false);
			const [pickerSubtab, setPickerSubtab] = useState("");

			
			return (
				<div>
					{!pickerOpen && 
						(<button
							onClick={() => setPickerOpen(true)}
						>
							Edit
						</button>)
					}
					{pickerOpen && !pickerSubtab && (
						<Popup open={pickerOpen} onClose={_ => setPickerOpen(false)} children={
							setting.structure.map(x => (
								<button
									key={x.id}
									className="settings-image-multi-select-button"
									onClick={() => setPickerSubtab(x.id)}
								>
									<ProfileAvatar avatarUrl={x.image}/>
								</button>
							))
						}/>
					)}
					{pickerOpen && pickerSubtab && (
						<Popup open={Boolean(pickerSubtab)} onClose={_ => setPickerSubtab("")} children={
							setting.allowedValues
								.filter(x => x.id.startsWith(pickerSubtab))
								.map(x => (
									<button
										key={x.id}
										className="settings-image-multi-select-button"
										onClick={() => console.log(x.value)}
									>
										<ProfileAvatar key={x.id} avatarUrl={x.value}/>
									</button>
								))
						}/>
					)}
				</div>
			);
		},
	}
})();

function getOptions (data) {

	const { displayedSettings, settingsData, changeSetting } = data;

	let result = [];

	for (const setting of displayedSettings) {

		const settingData = settingsData[setting.id];

		const changeThisSetting = value => changeSetting(setting.id, value);

		result.push(
			<SettingsOption
				key={setting.id}
				data={{ setting, settingData, changeThisSetting }}
			/>
		)
	}

	return result;
}

function SettingsOption ({ data }) {

	const { setting } = data;

	let [error, setError] = useState("");

	const OptionSwitcher = optionSwitchers[setting.type];

	return (
		<div className="settings-option">
			<div className="settings-option-top">
				<span className="settings-name"> { setting.name } </span>
				<OptionSwitcher {...data} setError={setError} />
			</div>
			<div className="settings-option-bottom">
				{
					error ? <ErrorMessage message={error} onAnimationEnd={() => setError("")} />:
					<Description setting={setting}/>
				}
			</div>
			
		</div>
	)
}

const SettingsOptions = (() => {

	return function SettingsOptions ({ data }) {

		const {
			currentTab,
			settingsConfig,
			settingsData,
			changeSetting,
		} = data;

		const displayedSettings = getDisplayedSettings(settingsConfig.settings, currentTab);
		const options = getOptions({ displayedSettings, settingsData, changeSetting });

		return (
			<section className="settings-options">
				
				{options}

			</section>
		);
	}
})();

export default SettingsOptions