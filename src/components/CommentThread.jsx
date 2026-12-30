/**
 * A comment and its replies.
 * @module components/CommentThread
 */
import Comment from './Comment';
import { useId, useState } from 'react';

/**
 * Whether a focused comment or active reply is inside this thread.
 * @memberof module:components/CommentThread~
 */
function containsComment(comment, id) {
  return (
    id != null &&
    (comment.id === id ||
      (comment.replies ?? []).some((reply) => containsComment(reply, id)))
  );
}

/**
 * @param {Object|Object[]} profiles
 * @returns {Object}
 * @function getProfile
 * @memberof module:components/CommentThread~
 */
function getProfile(profiles) {
  return Array.isArray(profiles) ? profiles[0] : profiles;
}

/**
 * Renders a comment and, recursively, its replies.
 * @param {Object} props The comment, the viewer's permissions, pending states and action handlers.
 * @function CommentThread
 * @memberof module:components/CommentThread~
 */
export default function CommentThread({
  currentProfile,
  comment,
  level = 0,
  rootComment = comment,
  parentProfile,
  isModerator,
  currentUserId,
  deletingCommentId,
  pendingPinId,
  canPin,
  replyToId,
  replyText,
  replyAvatarUrl,
  submittingReply,
  onReply,
  onReplyTextChange,
  onReplySubmit,
  onReplyCancel,
  onVote,
  onDelete,
  onEdit,
  onEditSubmit,
  onEditCancel,
  onTogglePin,
  userInfoCache,
  focusId,
  onFocusedLoaded,
}) {
  const profile = getProfile(comment.profiles);
  const vote = comment.project_comment_votes?.[0]?.value ?? 0;
  const voteCount = (comment.upvotes ?? 0) - (comment.downvotes ?? 0);
  const repliesId = useId();

  const focused = comment.id == focusId;

  const [replyExpansion, setReplyExpansion] = useState(null);
  // A notification reveals its branch by default, but never overrides a user's
  // subsequent collapse. A different focus target gets its own initial reveal.
  const repliesExpanded =
    replyExpansion?.focusId === focusId
      ? replyExpansion.expanded
      : containsComment(comment, focusId);
  const showReplies = repliesExpanded || containsComment(comment, replyToId);
  const setRepliesExpanded = (next) =>
    setReplyExpansion({
      focusId,
      expanded: typeof next === 'function' ? next(showReplies) : next,
    });

  return (
    <article
      className={`comment-thread${level > 0 ? ' is-reply' : ''}${level >= 3 ? ' is-deep-reply' : ''}`}
      style={{ '--thread-level': Math.min(level, 4) }}
    >
      <Comment
        currentProfile={currentProfile}
        profile={profile}
        comment={comment}
        userInfoCache={userInfoCache}
        focused={focused}
        onFocusedLoaded={onFocusedLoaded}
        edit={{
          onEdit,
          showEdit: comment.author_id === currentUserId,
          onEditSubmit,
          onEditCancel,
        }}
        delete={{
          onDelete,
          showDelete: isModerator || comment.author_id === currentUserId,
          deletingCommentId,
        }}
        pin={{
          onTogglePin,
          showPin: canPin,
          pendingPinId,
        }}
        vote={{
          onVote,
          vote,
          voteCount,
        }}
        reply={{
          onReply: (selected) => {
            setRepliesExpanded(true);
            onReply(selected, rootComment);
          },
          rootComment,
          level,
          parentProfile,
          repliesId,
          repliesExpanded: showReplies,
          setRepliesExpanded,
        }}
      />
      {showReplies &&
        (comment.replies?.length > 0 || replyToId === comment.id) && (
          <div
            className="comment-replies"
            id={repliesId}
            role="group"
            aria-label={`Replies to ${profile?.username || 'Member'}`}
          >
            {(comment.replies ?? []).map((reply) => (
              <CommentThread
                currentProfile={currentProfile}
                key={reply.id}
                comment={reply}
                level={level + 1}
                rootComment={rootComment}
                parentProfile={profile}
                isModerator={isModerator}
                currentUserId={currentUserId}
                deletingCommentId={deletingCommentId}
                pendingPinId={pendingPinId}
                canPin={canPin}
                replyToId={replyToId}
                replyText={replyText}
                replyAvatarUrl={replyAvatarUrl}
                submittingReply={submittingReply}
                onReply={onReply}
                onReplyTextChange={onReplyTextChange}
                onReplySubmit={onReplySubmit}
                onReplyCancel={onReplyCancel}
                onVote={onVote}
                onDelete={onDelete}
                onEditSubmit={onEditSubmit}
                onTogglePin={onTogglePin}
                userInfoCache={userInfoCache}
                focusId={focusId}
                onFocusedLoaded={onFocusedLoaded}
              />
            ))}
            {replyToId === comment.id && (
              <Comment
                currentProfile={currentProfile}
                profile={currentProfile}
                userInfoCache={userInfoCache}
                comment={{ author_id: currentProfile?.userId }}
                isForm
                form={{
                  formPrompt: 'Add a reply to this thread',
                  formAriaLabel: 'Write a reply',
                  formId: `reply-${comment.id}`,
                  formPlaceholder: 'Write a reply…',
                  onSubmit: onReplySubmit,
                  onCancel: onReplyCancel,
                  onTextChange: onReplyTextChange,
                  text: replyText,
                  submitting: submittingReply,
                }}
              />
            )}
          </div>
        )}
    </article>
  );
}
