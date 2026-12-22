'use client';

import { useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formSurfaceStyles } from '@/components/ui/form-surface';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import { ADMIN_EMAIL_PREFILL } from '@/lib/admin/admin-email-prefill';

type LoginResponse = { ok?: boolean; detail?: string };

// This card renders outside AdminShell, so nothing above it supplies light text. The shared
// Input and Label set no colour of their own; give them the explicit dark surface (GP-829).
const surface = formSurfaceStyles.dark;

export function AdminAccessDenied() {
  const [email, setEmail] = useState(ADMIN_EMAIL_PREFILL);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const data = (await res.json().catch(() => ({}))) as LoginResponse;
      if (!res.ok) {
        setError(data.detail ?? 'Invalid credentials');
        return;
      }

      // Reload so the server component can render the dashboard.
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <Card className={`w-full max-w-md ${surface.card}`}>
        <CardContent className="space-y-5 p-6">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold text-white">Access Denied</h1>
            <p className={`text-sm ${surface.help}`}>
              If you already signed in at the main login with an admin-capable account, try opening
              /admin again. Otherwise enter the dedicated admin email and password below.
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="admin-email" className={surface.label}>
                Email
              </Label>
              <Input
                id="admin-email"
                className={surface.input}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="username"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="admin-password" className={surface.label}>
                Password
              </Label>
              <Input
                id="admin-password"
                className={surface.input}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
            </div>

            {error ? <p className={`text-sm ${surface.error}`}>{error}</p> : null}

            <Button type="submit" disabled={loading} className="w-full rounded-sm bg-[#2490ed]">
              {loading ? 'Checking…' : 'Enter Admin Dashboard'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
