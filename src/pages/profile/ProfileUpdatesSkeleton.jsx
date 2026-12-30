import '../../styles/profile-skeleton.css';

export function UpdatesFeedSkeleton() {
  return (
    <div
      className="profile-updates-placeholder profile-skeleton"
      role="status"
      aria-label="Loading creator updates"
      aria-busy="true"
    >
      {[0, 1].map((index) => (
        <div className="profile-update" key={index} aria-hidden="true">
          <div className="profile-skeleton-bio loading" />
          <div className="profile-skeleton-bio profile-skeleton-short loading" />
          <div className="profile-skeleton-meta loading" />
        </div>
      ))}
    </div>
  );
}

export default function ProfileUpdatesSkeleton({ isOwnProfile }) {
  return (
    <section
      className={`profile-updates${isOwnProfile ? '' : ' profile-updates-public'}`}
      aria-label="Loading updates section"
    >
      {isOwnProfile && (
        <div
          className="profile-skeleton profile-update-composer-placeholder"
          aria-hidden="true"
        >
          <div className="profile-skeleton-title loading" />
          <div className="profile-skeleton-textarea loading" />
          <div className="profile-skeleton-button loading" />
        </div>
      )}
      <div className="profile-updates-feed">
        <UpdatesFeedSkeleton />
      </div>
    </section>
  );
}
