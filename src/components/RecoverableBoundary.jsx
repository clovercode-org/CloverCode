import { Component } from 'react';

/** Keep optional section failures from unmounting an editor with unsaved work. */
export default class RecoverableBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate(previous) {
    if (previous.resetKey !== this.props.resetKey && this.state.failed)
      this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="section-load-error" role="alert">
        <h2>{this.props.title || 'This page could not finish loading'}</h2>
        <p>
          {this.props.message ||
            'A connection or module-loading error interrupted this page. Reload to try again.'}
        </p>
        <button
          type="button"
          className="button-secondary"
          onClick={this.props.onRetry || (() => window.location.reload())}
        >
          {this.props.onRetry ? 'Try again' : 'Reload page'}
        </button>
      </section>
    );
  }
}
