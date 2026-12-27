
/*
 * Validator functions are only required for settings that do not have an allowed values list.
 @param data {object} value to be validated, among other things (session, supabase)
 @returns Promise rejecting with error message if value is invalid, otherwise resolving with value
*/

export default {
	username (data) {

		const { session, supabase, value } = data;

		if (!/^[a-zA-Z0-9_]{3,24}$/.test(value)) return Promise.reject("Username must be 3–24 characters and use only letters, numbers, or underscores.");

		return supabase
			.from('profiles')
			.select('id')
			.eq('username', value)
			.neq('id', data.session.user.id)
			.maybeSingle()
			.then(({ data: existing, error }) => {
				if (error) return Promise.reject("Error checking username");
				if (existing) return Promise.reject("Username taken");

				return value;
			});
	},

	defaultlanguage(data) {
		const value = data.value;
		return Promise.reject("not implemented");
	},

	receivenotifications(data) {
		const value = data.value;
		return Promise.reject("not implemented");
	},

}