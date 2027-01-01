// Supabase owns both the invitation proof and the project membership.
// Actor and recipient identities on response come exclusively from auth.uid().
export async function inviteContributor(client, projectId, recipientId) {
  const { data, error } = await client.rpc('invite_project_contributor', {
    p_project: projectId,
    p_recipient: recipientId,
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error('Could not confirm invitation.');
  return data;
}

export async function answerInvitation(client, request, invitation, accept) {
  if (invitation.source === 'v2') {
    // Only V2 can authenticate a pre-migration invitation. Never promote an
    // unverified project ID from a browser into a database membership.
    let result;
    try {
      result = await request(
        `/api/v2/me/invitations/${encodeURIComponent(invitation.id)}/respond`,
        { method: 'POST', body: { accept } },
      );
    } catch (error) {
      if (accept && error.message === 'Contributor acceptance unavailable') {
        throw new Error(
          'This older invitation could not be accepted. Ask the owner to send a new invitation from Manage contributors.',
          { cause: error },
        );
      }
      throw error;
    }
    if (result?.notificationId !== invitation.id || result.accepted !== accept)
      throw new Error('Could not confirm invitation response.');
    return;
  }

  const { data, error } = await client.rpc('respond_project_invitation', {
    p_invitation: invitation.id,
    p_accept: accept,
  });
  if (error) throw new Error(error.message);
  if (data !== accept)
    throw new Error('Could not confirm invitation response.');
}
