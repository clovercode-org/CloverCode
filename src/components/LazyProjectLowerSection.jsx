import { Component, lazy, Suspense } from 'react';
import RecoverableBoundary from './RecoverableBoundary';
import CloverLoading from './CloverLoading';

const createSection = () =>
  lazy(() => import('../pages/project-editor/ProjectLowerSection'));

export default class LazyProjectLowerSection extends Component {
  state = { attempt: 0, Section: createSection() };

  retry = () =>
    this.setState((current) => ({
      attempt: current.attempt + 1,
      Section: createSection(),
    }));

  render() {
    const { Section, attempt } = this.state;
    return (
      <RecoverableBoundary
        resetKey={`${this.props.identity?.project?.id}:${attempt}`}
        title="Comments and documentation could not load"
        message="Your program is still open. Retry this section without restarting the editor."
        onRetry={this.retry}
      >
        <Suspense
          fallback={
            <CloverLoading label="Loading comments and documentation…" />
          }
        >
          <Section {...this.props} />
        </Suspense>
      </RecoverableBoundary>
    );
  }
}
