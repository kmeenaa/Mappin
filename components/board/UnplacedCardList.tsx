import type { Card } from "@/lib/types";
import { copy } from "@/content/copy";

type UnplacedCardListProps = {
  cards: Card[];
  onPlace: (cardId: string) => void;
};

// 아직 놓지 않은 카드. 끌거나 누르면 칠판의 빈자리에 놓인다 (docs/screens.md 놓기, 가안: 여기서는 눌러서 놓는다).
export function UnplacedCardList({ cards, onPlace }: UnplacedCardListProps) {
  return (
    <div className="flex flex-col gap-2">
      {cards.length === 0 ? (
        <p className="text-[14px] text-ink-soft">{copy.board.emptyUnplaced}</p>
      ) : (
        <ul className="flex flex-wrap gap-2" aria-label={copy.board.unplacedTitle}>
          {cards.map((card) => (
            <li key={card.id}>
              <button
                type="button"
                onClick={() => onPlace(card.id)}
                className="rounded-[10px] border-2 border-wood-light bg-paper px-[18px] py-[10px] font-display text-[20px] text-ink drop-shadow-[0_2px_2px_rgba(74,51,38,0.12)] transition hover:brightness-95"
              >
                {card.text}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
