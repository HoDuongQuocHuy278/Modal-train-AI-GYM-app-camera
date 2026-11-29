import React from 'react';
import { cn } from '@/utils/cn';

// --- FormField: Label + content wrapper ---
interface FormFieldProps {
  label: string;
  required?: boolean;
  helper?: string;
  error?: string;
  className?: string;
  children: React.ReactNode;
}

export function FormField({
  label,
  required,
  helper,
  error,
  className,
  children,
}: FormFieldProps) {
  return (
    <div className={cn('form-group', className)}>
      <label className="form-label">
        {label}
        {required && <span className="text-[var(--red)] ml-0.5">*</span>}
      </label>
      {children}
      {error ? (
        <span className="field-error" role="alert">
          {error}
        </span>
      ) : (
        helper && <span className="form-helper">{helper}</span>
      )}
    </div>
  );
}

// --- FormInput: Styled text/number input ---
interface FormInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  mono?: boolean;
  uppercase?: boolean;
  hasError?: boolean;
}

export function FormInput({
  mono,
  uppercase,
  hasError,
  className,
  ...props
}: FormInputProps) {
  return (
    <input
      className={cn(
        'form-input',
        mono && 'font-mono',
        uppercase && 'uppercase',
        hasError && 'border-[var(--red)]',
        className,
      )}
      aria-invalid={hasError ? true : undefined}
      {...props}
    />
  );
}

// --- FormSelect: Styled select dropdown ---
interface FormSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  children: React.ReactNode;
}

export function FormSelect({ className, children, ...props }: FormSelectProps) {
  return (
    <select className={cn('form-select', className)} {...props}>
      {children}
    </select>
  );
}

// --- FormSectionHeader: Section divider title inside form ---
interface FormSectionHeaderProps {
  icon: React.ReactNode;
  title: string;
}

export function FormSectionHeader({ icon, title }: FormSectionHeaderProps) {
  return (
    <div className="flex items-center gap-2 pb-2 border-b border-[var(--line)] text-xs font-semibold text-[var(--ink)]">
      {icon}
      <span>{title}</span>
    </div>
  );
}
