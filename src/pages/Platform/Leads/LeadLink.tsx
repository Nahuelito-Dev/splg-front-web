import { Navigate, useParams } from 'react-router-dom';

/** `/platform/leads/:id` (el enlace de los correos) abre el listado con la ficha de ese lead. */
export const LeadLink = () => {
  const { id = '' } = useParams<{ id: string }>();
  return <Navigate to={`/platform/leads?lead=${encodeURIComponent(id)}`} replace />;
};
