import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Button, Form, FormInput, FormSelect, FormTextArea, Modal } from '../../../common/components/ui';
import { errorMessage } from '../../../services/api/errors';
import type { TechnicalSetting } from '../../../services/api/types';
import { useAllPlatformCompanies } from '../../../services/queries/platformConsole';
import { useSetTechnicalSetting } from '../../../services/queries/technicalSettings';
import { notify } from '../../../utils/notifications';
import {
  REASON_MAX,
  REASON_MIN,
  formatValue,
  generalValue,
  isInterval,
  rangeHint,
  settingSchema,
  toBody,
  toInput,
  unitOptions,
  type SettingInput,
} from './technicalSettingRules';

const FORM_ID = 'technical-setting';

/** Qué se cambia: el valor general, el de una empresa, o uno nuevo para la empresa que se elija. */
export type SettingScope =
  | { kind: 'general' }
  | { kind: 'company'; company: { id: string; name: string; value: number } }
  | { kind: 'new-company' };

export interface SettingChange {
  setting: TechnicalSetting;
  scope: SettingScope;
  /** Quitar el valor en vez de cambiarlo. */
  clear: boolean;
}

interface Props {
  change: SettingChange;
  /** El ajuste como está ahora en la lista: puede haber cambiado desde que se abrió el diálogo. */
  latest?: TechnicalSetting;
  onClose: () => void;
}

const titleOf = ({ scope, clear }: SettingChange): string => {
  if (scope.kind === 'general') return clear ? '¿Volver al valor de fábrica?' : 'Cambiar el valor general';
  if (scope.kind === 'new-company') return 'Valor propio para una empresa';
  return clear ? `¿Quitar el valor propio de ${scope.company.name}?` : `Cambiar el valor de ${scope.company.name}`;
};

const effectOf = ({ setting, scope, clear }: SettingChange): string => {
  if (scope.kind !== 'general') {
    return clear
      ? `Le vuelve a regir el valor general: ${formatValue(setting, generalValue(setting))}.`
      : 'Rige sólo para esa empresa, aunque cambie el valor general.';
  }
  const own = setting.exceptions.length;
  const kept =
    own === 0
      ? ''
      : own === 1
        ? ' La empresa con valor propio no cambia.'
        : ` Las ${own} empresas con valor propio no cambian.`;
  return clear
    ? `Rige ${formatValue(setting, setting.defaultValue)} para todas las empresas.${kept}`
    : `Rige para todas las empresas desde el ciclo siguiente.${kept}`;
};

/** Lo que rige ahora donde se está por cambiar. */
const currentValue = (setting: TechnicalSetting, scope: SettingScope): number =>
  (scope.kind === 'company'
    ? setting.exceptions.find((e) => e.distributorId === scope.company.id)?.value
    : undefined) ?? generalValue(setting);

/** Las empresas que todavía no tienen valor propio; mientras faltan páginas lo dice. */
const CompanyField = ({ setting }: { setting: TechnicalSetting }) => {
  const { companies, total, loading, error } = useAllPlatformCompanies();
  const taken = new Set(setting.exceptions.map((e) => e.distributorId));
  const free = companies.filter((company) => !taken.has(company.id));
  return (
    <FormSelect
      name="companyId"
      label="Empresa"
      required
      hint={
        error
          ? 'No se pudieron cargar las empresas: cerrá y volvé a intentar.'
          : loading
            ? `Cargando empresas… (${companies.length} de ${total ?? '…'})`
            : free.length === 0
              ? 'Todas las empresas ya tienen un valor propio.'
              : undefined
      }
      options={[
        { value: '', label: 'Elegí una empresa' },
        ...free.map((company) => ({
          value: company.id,
          label: company.ownedByPlatform ? `${company.name} (propia)` : company.name,
        })),
      ]}
    />
  );
};

/** Cambiar o quitar un ajuste técnico, siempre con motivo (`PUT /v3/platform/technical-settings/:key…`). */
export const TechnicalSettingModal = ({ change: opened, latest, onClose }: Props) => {
  const { scope, clear } = opened;
  const setting = latest ?? opened.setting;
  const change = { ...opened, setting };
  const save = useSetTechnicalSetting();
  const [serverError, setServerError] = useState<string | null>(null);
  const pickCompany = scope.kind === 'new-company';
  const now = currentValue(setting, scope);
  const changedMeanwhile = now !== currentValue(opened.setting, scope);
  const schema = useMemo(() => settingSchema(setting, { clear, pickCompany }), [setting, clear, pickCompany]);
  const methods = useForm<SettingInput>({ resolver: zodResolver(schema), defaultValues: toInput(setting, now) });
  const reason = useWatch({ control: methods.control, name: 'reason' });
  const busy = save.isPending;

  const submit = (values: SettingInput) => {
    if (busy) return;
    setServerError(null);
    const companyId = scope.kind === 'company' ? scope.company.id : pickCompany ? values.companyId : undefined;
    save.mutate(
      { key: setting.key, companyId, body: toBody(setting, values, clear) },
      {
        onSuccess: () => {
          notify.success(clear ? 'Valor quitado' : 'Valor guardado');
          onClose();
        },
        onError: (error) => setServerError(errorMessage(error)),
      },
    );
  };

  return (
    <Modal
      open
      onClose={onClose}
      closeBlocked={busy}
      size="sm"
      title={titleOf(change)}
      description={setting.label}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button type="submit" form={FORM_ID} loading={busy}>
            {clear ? (scope.kind === 'general' ? 'Volver al de fábrica' : 'Quitar') : 'Guardar'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-ink-2">{effectOf(change)}</p>
        {changedMeanwhile && (
          <p role="status" className="rounded-lg border border-warn bg-warn-soft px-3 py-2 text-sm text-ink">
            Otra persona cambió este valor mientras lo editabas: ahora rige {formatValue(setting, now)}. Si seguís,
            queda lo que pongas acá.
          </p>
        )}
        {serverError && (
          <p role="alert" className="rounded-lg border border-danger bg-danger-soft px-3 py-2 text-sm text-danger">
            {serverError}
          </p>
        )}
        <Form methods={methods} id={FORM_ID} onSubmit={submit} className="space-y-4">
          {pickCompany && <CompanyField setting={setting} />}
          {!clear && (
            <div>
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <FormInput name="amount" label="Valor" type="number" inputMode="numeric" min={0} required />
                </div>
                {isInterval(setting) && (
                  <div className="min-w-0 flex-1">
                    <FormSelect
                      name="unit"
                      label="Unidad"
                      options={unitOptions(setting)}
                      registerOptions={{ deps: ['amount'] }}
                    />
                  </div>
                )}
              </div>
              <p className="mt-1 text-xs text-muted">{rangeHint(setting)}</p>
            </div>
          )}
          <FormTextArea
            name="reason"
            label="Motivo"
            required
            maxLength={REASON_MAX}
            placeholder="Por qué se cambia: queda en la auditoría"
            hint={`Entre ${REASON_MIN} y ${REASON_MAX} caracteres · ${reason.trim().length}/${REASON_MAX}`}
          />
        </Form>
      </div>
    </Modal>
  );
};
