import { Component } from 'react'
import { EmptyState } from './Common'

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error(`[AB] ${this.props.label || 'UI'} crashed`, error, info)
  }

  reset = () => this.setState({ error: null })

  render() {
    if (this.state.error) {
      return (
        <div className="screen">
          <EmptyState
            icon="⚠️"
            title="Something went wrong"
            message={this.props.label ? `${this.props.label} hit an error. Your other modes are still available.` : 'This view hit an error.'}
            action={
              <button type="button" className="button primary small" onClick={this.reset}>Reload this view</button>
            }
          />
        </div>
      )
    }
    return this.props.children
  }
}
