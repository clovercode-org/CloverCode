
function loadSettings(session): Promise<any> {

	if (!session?.user?.id) return Promise.reject("You must be logged in to view settings");

	try {
		const settings = JSON.parse(localStorage.getItem("settings-" + session.user.id));

		return Promise.resolve(settings);
	} catch (e) {
		return Promise.reject(e);
	}
}

export default loadSettings;