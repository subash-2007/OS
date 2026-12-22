import React from 'react';
import { Layers } from 'lucide-react';

interface ModulePlaceholderPageProps {
  title: string;
  phase: string;
  description: string;
  features: string[];
}

export const ModulePlaceholderPage: React.FC<ModulePlaceholderPageProps> = ({
  title,
  phase,
  description,
  features,
}) => {
  return (
    <div className="space-y-6">
      <div>
        <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-800 border border-blue-200">
          {phase}
        </span>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">{title}</h1>
        <p className="mt-1 text-sm text-slate-500">{description}</p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex items-center gap-3 mb-4">
          <div className="rounded-lg bg-slate-900 p-2.5 text-white">
            <Layers className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">Planned Capabilities</h2>
            <p className="text-xs text-slate-500">
              Module route and RBAC protection are active; full workflows arrive in {phase}.
            </p>
          </div>
        </div>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm text-slate-700">
          {features.map((f) => (
            <li key={f} className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-600 shrink-0" />
              <span>{f}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};
