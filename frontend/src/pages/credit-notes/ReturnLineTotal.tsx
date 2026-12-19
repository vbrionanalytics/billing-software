import formatCurrency from '../../utils/formatting';
import { returnLineCreditAmount, type BilledLine, type ReturnSelection } from '../../utils/creditNoteAmounts';

type Props = {
  selection: ReturnSelection;
  billedLine?: BilledLine;
  billedLineTotal: number;
  invalid: boolean;
  currencyCode: string;
};

export default function ReturnLineTotal({ selection, billedLine, billedLineTotal, invalid, currencyCode }: Props) {
  const credited = invalid ? 0 : returnLineCreditAmount(selection, billedLine);
  const fullLine = !invalid && selection.quantity === selection.item.quantity;
  return (
    <div className="credit-line__total">
      <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.85rem' }}>Credit</p>
      <strong style={credited === 0 ? { color: 'var(--text-muted)' } : undefined}>
        {formatCurrency(credited, currencyCode)}
      </strong>
      {!fullLine ? (
        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.75rem' }}>
          of {formatCurrency(billedLineTotal, currencyCode)}
        </p>
      ) : null}
    </div>
  );
}
