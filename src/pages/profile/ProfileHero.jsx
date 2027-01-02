import UiIcon from '../../components/UiIcon';
/**
 * Profile header.
 * @module pages/profile/ProfileHero
 */

import { useState } from 'react';
import { Link } from 'react-router-dom';

import ProfileAvatar from '../../components/ProfileAvatar';
import EditButton from './buttons/EditButton';
import RoleBadges from '../../components/RoleBadges';
import SubscribeButton from './buttons/SubscribeButton';
import FlagForm from '../../components/FlagForm';
import FlagIcon from '@mui/icons-material/Flag';
import '../../styles/profile-skeleton.css';

/**
 * Subscriber count.
 * @param {Object} props `subscribers`.
 * @function SubscriberIcon
 * @memberof module:pages/profile/ProfileHero~
 */
function SubscriberIcon({ subscribers }) {
  return (
    <div className="profile-subscribers">
      <UiIcon name="group" />
      <span
        className="subscribers-count"
        title={
          subscribers === null ? 'Subscriber count unavailable' : undefined
        }
      >
        {subscribers === null
          ? 'Unavailable'
          : `${subscribers.toLocaleString()} ${subscribers === 1 ? 'subscriber' : 'subscribers'}`}
      </span>
    </div>
  );
}

/**
 * @param {Object} props `data`: session, profile and subscription state.
 * @function ProfileHero
 * @memberof module:pages/profile/ProfileHero~
 */
export default function ProfileHero({ data }) {
  const [flagFormOpen, setFlagFormOpen] = useState(false);
  const {
    session,
    profile,
    isOwnProfile,
    subscribers,
    subscribed,
    subscribeToProfile,
  } = data;
  const subscriptionLoading =
    profile.loadedSections && !profile.loadedSections.subscription;

  return (
    <section className="profile-hero">
      <ProfileAvatar avatarUrl={profile.avatar_url} size="large" />

      <div className="profile-details">
        <div className="profile-heading-row">
          <h1 data-page-title={profile.username || 'New creator'}>
            {profile.username || 'New creator'}
            <RoleBadges roles={profile.project_moderators} />
          </h1>
          {session?.user.id === profile.id ? (
            <EditButton session={session} profile={profile} />
          ) : (
            <button
              type="button"
              className="report-user profile-edit-link"
              onClick={() => setFlagFormOpen(true)}
            >
              <FlagIcon /> Report User
            </button>
          )}
        </div>

        {profile.bio && <p className="profile-bio">{profile.bio}</p>}

        <div className="profile-subscribing">
          {subscriptionLoading ? (
            <div
              className="profile-subscription-skeleton profile-skeleton"
              role="status"
              aria-label="Loading subscriptions"
            >
              <div
                className="profile-skeleton-stat loading"
                aria-hidden="true"
              />
              <div
                className="profile-skeleton-subscriptions loading"
                aria-hidden="true"
              />
            </div>
          ) : (
            <>
              <div className="profile-subscription-pill">
                <SubscriberIcon subscribers={subscribers} />
                <SubscribeButton
                  isOwnProfile={isOwnProfile}
                  subscribed={subscribed}
                  subscribers={subscribers}
                  handleSubscribe={subscribeToProfile}
                />
              </div>
              {isOwnProfile && (
                <Link
                  className="button-secondary"
                  to={`/subscriptions/${profile.id}`}
                >
                  Your subscriptions
                </Link>
              )}
            </>
          )}
        </div>
      </div>

      {flagFormOpen && (
        <FlagForm
          targetType="user"
          target={profile}
          setFlagFormIsOpen={setFlagFormOpen}
        />
      )}
    </section>
  );
}
