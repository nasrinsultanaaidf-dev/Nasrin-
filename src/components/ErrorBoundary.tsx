import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let friendly = 'অ্যাপ্লিকেশন লোড করতে সাময়িক সমস্যা হয়েছে।';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed?.error?.includes('Quota exceeded')) {
        friendly =
          'আজকের ফ্রি ডেটাবেস কোটা শেষ হয়ে গেছে। অনুগ্রহ করে আগামীকাল আবার চেষ্টা করুন।';
      } else if (parsed?.error?.includes('permission')) {
        friendly =
          'এই তথ্য দেখার জন্য আপনার অ্যাকাউন্টে লগইন বা অনুমতি প্রয়োজন।';
      }
    } catch {
      if (error.message.includes('Quota exceeded')) {
        friendly =
          'আজকের ফ্রি ডেটাবেস কোটা শেষ হয়ে গেছে। অনুগ্রহ করে আগামীকাল আবার চেষ্টা করুন।';
      }
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-surface text-on-surface flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-surface-container-lowest rounded-xl border border-outline-variant/50 shadow-sm p-6 text-center flex flex-col items-center gap-3">
            <div className="w-11 h-11 rounded-lg bg-secondary-fixed text-secondary flex items-center justify-center">
              <AlertCircle className="w-6 h-6" aria-hidden="true" />
            </div>
            <h1 className="text-lg font-bold text-on-surface">
              একটি ত্রুটি ঘটেছে
            </h1>
            <p className="text-sm text-on-surface-variant leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-on-primary hover:bg-primary-container text-sm font-semibold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>পুনরায় লোড করুন</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
