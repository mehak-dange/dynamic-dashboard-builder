import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Sparkles, UserPlus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { extractApiError } from '../../lib/apiClient';
import { ErrorBanner } from '../../components/common/StateViews';

const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(100),
    email: z.string().trim().email('Please enter a valid email address'),
    password: z.string().min(8, 'Password must be at least 8 characters').max(72, 'Password cannot exceed 72 characters'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type RegisterFormValues = z.infer<typeof registerSchema>;

export function RegisterPage() {
  const { register: registerUser, login } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    try {
      await registerUser(values.fullName, values.email, values.password);
      await login(values.email, values.password);
      notify('success', 'Account created! Welcome to InsightForge.');
      navigate('/app', { replace: true });
    } catch (err) {
      setServerError(extractApiError(err, 'Registration failed'));
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_0.95fr]">
      <div className="relative hidden flex-col justify-between border-r border-white/[0.06] bg-[#0B101A] p-10 lg:flex">
        <Link to="/" className="inline-flex items-center gap-2.5 font-semibold text-white">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600">
            <Sparkles className="h-4 w-4 text-white" />
          </div>
          InsightForge
        </Link>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-300">Start a workspace</p>
          <h2 className="mt-3 max-w-md text-3xl font-semibold text-white">Bring a dataset in, define the metrics, and share a dashboard your team can audit.</h2>
        </div>
        <p className="text-xs text-slate-500">Roles stay on the workspace: Owner, Admin, Editor, and Viewer.</p>
      </div>
      <div className="flex items-center justify-center p-4">
      <div className="surface w-full max-w-md p-8 shadow-pop">
        <Link to="/" className="inline-flex items-center gap-2 font-semibold text-slate-900 dark:text-white lg:hidden">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600">
            <Sparkles className="h-4 w-4 text-white" />
          </div>
          <span>InsightForge</span>
        </Link>

        <h1 className="mt-6 text-2xl font-semibold text-slate-900 dark:text-white lg:mt-0">Create your account</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Start building explainable dashboards from your CSV data.
        </p>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
          {serverError && <ErrorBanner message={serverError} />}

          <div>
            <label htmlFor="reg-name" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Full name
            </label>
            <input
              id="reg-name"
              type="text"
              {...register('fullName')}
              className="field"
              placeholder="Mehak Dange"
            />
            {errors.fullName && <p className="mt-1 text-xs text-rose-600">{errors.fullName.message}</p>}
          </div>

          <div>
            <label htmlFor="reg-email" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Email address
            </label>
            <input
              id="reg-email"
              type="email"
              {...register('email')}
              className="field"
              placeholder="mehak@company.com"
            />
            {errors.email && <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p>}
          </div>

          <div>
            <label htmlFor="reg-password" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Password
            </label>
            <input
              id="reg-password"
              type="password"
              {...register('password')}
              className="field"
              placeholder="At least 8 characters"
            />
            {errors.password && <p className="mt-1 text-xs text-rose-600">{errors.password.message}</p>}
          </div>

          <div>
            <label htmlFor="reg-confirm" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Confirm password
            </label>
            <input
              id="reg-confirm"
              type="password"
              {...register('confirmPassword')}
              className="field"
              placeholder="Repeat password"
            />
            {errors.confirmPassword && <p className="mt-1 text-xs text-rose-600">{errors.confirmPassword.message}</p>}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="btn-primary w-full py-2.5"
          >
            <UserPlus className="w-4 h-4" />
            {isSubmitting ? 'Creating account...' : 'Create Account'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-brand-600 hover:text-brand-500">
            Sign in
          </Link>
        </p>
      </div>
      </div>
    </div>
  );
}
