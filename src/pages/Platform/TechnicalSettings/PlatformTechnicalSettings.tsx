import { Pencil, Plus, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  IconButton,
  LoadingState,
  PageContainer,
  PageHeader,
} from '../../../common/components/ui';
import type { TechnicalSetting, TechnicalSettingChange } from '../../../services/api/types';
import { useTechnicalSettings } from '../../../services/queries/technicalSettings';
import { formatDateTime } from '../../../utils/format';
import { TechnicalSettingModal, type SettingChange } from './TechnicalSettingModal';
import { formatValue, generalValue, groupByProcess } from './technicalSettingRules';

/** Quién, cuándo y por qué: el último cambio de un valor. */
const ChangeNote = ({ change }: { change: TechnicalSettingChange }) => (
  <p className="mt-0.5 break-words text-xs text-muted">
    {formatDateTime(change.updatedAt)}
    {change.updatedByName ? ` · ${change.updatedByName}` : ''} · {change.reason}
  </p>
);

const SettingRow = ({
  setting,
  onChange,
}: {
  setting: TechnicalSetting;
  onChange: (change: SettingChange) => void;
}) => {
  const fixed = setting.globalValue !== null;
  return (
    <li className="py-5 first:pt-0 last:pb-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h3 className="text-sm font-medium text-ink">{setting.label}</h3>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink">
            <span className="tabular-nums font-semibold">{formatValue(setting, generalValue(setting))}</span>
            <Badge label={fixed ? { text: 'Valor general', tone: 'success' } : { text: 'De fábrica', tone: 'info' }} />
            {fixed && (
              <span className="text-xs text-muted">De fábrica: {formatValue(setting, setting.defaultValue)}</span>
            )}
          </p>
          {setting.globalChange && <ChangeNote change={setting.globalChange} />}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button
            variant="secondary"
            aria-label={`Cambiar el valor general: ${setting.label}`}
            onClick={() => onChange({ setting, scope: { kind: 'general' }, clear: false })}
          >
            Cambiar
          </Button>
          {fixed && (
            <Button
              variant="secondary"
              aria-label={`Volver al valor de fábrica: ${setting.label}`}
              onClick={() => onChange({ setting, scope: { kind: 'general' }, clear: true })}
            >
              Volver al de fábrica
            </Button>
          )}
        </div>
      </div>

      {setting.exceptions.length > 0 && (
        <ul
          aria-label={`Empresas con valor propio: ${setting.label}`}
          className="mt-3 divide-y divide-outline rounded-lg border border-outline"
        >
          {setting.exceptions.map((exception) => {
            const company = {
              id: exception.distributorId,
              name: exception.distributorName,
              value: exception.value,
            };
            return (
              <li key={company.id} className="flex items-start justify-between gap-3 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="break-words text-sm text-ink">
                    {company.name}:{' '}
                    <span className="tabular-nums font-semibold">{formatValue(setting, company.value)}</span>
                  </p>
                  <ChangeNote change={exception} />
                </div>
                <div className="flex shrink-0 gap-1">
                  <IconButton
                    label={`Cambiar el valor de ${company.name}`}
                    icon={<Pencil className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => onChange({ setting, scope: { kind: 'company', company }, clear: false })}
                  />
                  <IconButton
                    label={`Quitar el valor propio de ${company.name}`}
                    icon={<RotateCcw className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => onChange({ setting, scope: { kind: 'company', company }, clear: true })}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Button
        variant="ghost"
        className="-ml-4 mt-2"
        icon={<Plus className="h-4 w-4" aria-hidden="true" />}
        aria-label={`Agregar un valor propio para una empresa: ${setting.label}`}
        onClick={() => onChange({ setting, scope: { kind: 'new-company' }, clear: false })}
      >
        Valor para una empresa
      </Button>
    </li>
  );
};

/**
 * Los ajustes técnicos de los procesos automáticos (`/v3/platform/technical-settings`): cada cuánto corren y cuánto
 * toman por vez. Son de la plataforma porque hacen al costo y a la carga del servidor; lo del negocio (plazos,
 * umbrales, horarios) lo configura cada empresa.
 */
export const PlatformTechnicalSettings = () => {
  const { data, isPending, error, refetch } = useTechnicalSettings();
  const [change, setChange] = useState<SettingChange | null>(null);
  return (
    <PageContainer size="md" stack>
      <PageHeader
        title="Ajustes técnicos"
        description="Cada cuánto corren los procesos automáticos y cuánto toman por vez: un valor general y, si hace falta, uno propio para una empresa."
      />
      {error ? (
        <ErrorState error={error} resource="Los ajustes técnicos" onRetry={() => void refetch()} />
      ) : isPending ? (
        <LoadingState label="Cargando los ajustes técnicos…" />
      ) : data.items.length === 0 ? (
        <EmptyState title="No hay ajustes técnicos" description="La API no devolvió ninguno." />
      ) : (
        groupByProcess(data.items).map((group) => (
          <Card key={group.process} className="p-5 sm:p-6">
            <CardHeader title={group.title} className="" />
            <ul className="mt-4 divide-y divide-outline">
              {group.settings.map((setting) => (
                <SettingRow key={setting.key} setting={setting} onChange={setChange} />
              ))}
            </ul>
          </Card>
        ))
      )}
      {change && (
        <TechnicalSettingModal
          change={change}
          latest={data?.items.find((item) => item.key === change.setting.key)}
          onClose={() => setChange(null)}
        />
      )}
    </PageContainer>
  );
};
