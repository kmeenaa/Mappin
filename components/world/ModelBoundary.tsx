"use client";

import { Component, type ReactNode } from "react";

type Props = { fallback: ReactNode; onError?: (error: Error) => void; children: ReactNode };
type State = { failed: boolean };

// 모델 파일이 없거나 읽기에 실패하면 기본 도형을 보여주고 화면은 계속 쓸 수 있게 한다.
export class ModelBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    this.props.onError?.(error);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
