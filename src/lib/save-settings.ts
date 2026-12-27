
function saveSettings(settings, session): Promise<any> {

	if (!session?.user?.id) return Promise.reject("You must be logged in to view settings");

	try {
		localStorage.setItem("settings-" + session.user.id, JSON.stringify(settings));

		return Promise.resolve(settings);
	} catch (e) {
		return Promise.reject(e);
	}
}

export default saveSettings;