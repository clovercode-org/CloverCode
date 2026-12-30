/**
 * `/profile/:id`, where `:id` is a username or, in older links, an account ID.
 * @module pages/profile/ProfileRoute
 */
import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import ProfileSkeleton from '../../components/ProfileSkeleton';
import { useAuth } from '../../lib/AuthContext';
import { supabase } from '../../lib/supabase';
import Profile from './main';

const ACCOUNT_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * Looks up the account, then shows its username in the address bar.
 * @function ProfileRoute
 * @memberof module:pages/profile/ProfileRoute~
 */
export default function ProfileRoute() {
  const { id: param } = useParams();
  const { profileRevision } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [found, setFound] = useState(null);
  const isId = ACCOUNT_ID.test(param);
  // Still true after the address changes from the ID to the username.
  const matches =
    Boolean(found) &&
    (found.id === param ||
      found.username?.toLowerCase() === param.toLowerCase());

  useEffect(() => {
    if (matches) return;
    let active = true;
    const query = supabase.from('profiles').select('id,username');
    // "_" is a wildcard to ilike, and common in usernames.
    const request = isId
      ? query.eq('id', param)
      : query.ilike('username', param.replace(/[\\%_]/g, '\\$&'));
    request.maybeSingle().then(({ data, error }) => {
      if (active)
        setFound(
          data ?? {
            id: isId ? param : null,
            username: isId ? null : param,
            error: error?.message,
          },
        );
    });
    return () => {
      active = false;
    };
  }, [param, isId, matches, profileRevision]);

  useEffect(() => {
    const username = matches ? found.username : null;
    // "edit" would open the edit page, so that account keeps its ID.
    if (!username || username === param || username.toLowerCase() === 'edit')
      return;
    // Leave the address alone while notifications are open over this page.
    if (
      !window.location.pathname.endsWith(
        `/profile/${encodeURIComponent(param)}`,
      )
    )
      return;
    navigate(
      {
        pathname: `/profile/${encodeURIComponent(username)}`,
        search: location.search,
        hash: location.hash,
      },
      { replace: true, state: location.state },
    );
  }, [matches, found, param, navigate, location]);

  if (!matches) return <ProfileSkeleton />;
  if (!found.id) {
    return (
      <main className="profile-page">
        <p className="state-message state-error" role="alert">
          {found.error || 'This profile could not be found.'}
        </p>
      </main>
    );
  }
  return <Profile key={found.id} id={found.id} />;
}
