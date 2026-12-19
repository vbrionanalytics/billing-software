import { BRAND } from '../config/brand';
import ConfirmDialog from './ConfirmDialog';

const FEEDBACK_MAILTO = `mailto:${BRAND.email}?subject=${encodeURIComponent(`${BRAND.product}: feature request or bug report`)}`;

export default function FeedbackDialog({ onClose }: { onClose: () => void }) {
  const openEmail = () => {
    window.location.href = FEEDBACK_MAILTO;
    onClose();
  };

  return (
    <ConfirmDialog
      title="Request a feature or report a bug"
      message={`Email us at ${BRAND.email} and tell us what you need or what went wrong. You can also call ${BRAND.phone}.`}
      confirmText="Write an email"
      cancelText="Not now"
      onConfirm={openEmail}
      onCancel={onClose}
    />
  );
}
