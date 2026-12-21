import type { ReactNode } from 'react';

export enum Align {
  Left = 'left',
  Center = 'center',
  Right = 'right'
}

type Item = { label: string; qty: number };

type Props = {
  title: string;
  description?: string;
  count?: number;
  opacity?: number;
  /**
   * How far along the bar is.
   * @unit %
   */
  progress?: number;
  /** @control slider @min 8 @max 40 @step 2 @unit px */
  radius?: number;
  featured?: boolean;
  tone?: 'sm' | 'md' | 'lg';
  variant?: 'a' | 'b' | 'c' | 'd' | 'e';
  align?: Align;
  accent?: string;
  cover?: string;
  href?: string;
  fontFamily?: string;
  launch?: Date;
  tags?: string[];
  items?: Item[];
  author?: { name: string; email: string };
  children?: ReactNode;
  /** @label Pick handler */
  onSelect?: () => void;
  /** @hidden */
  debug?: boolean;
};

export function Showcase({ title, description = '', count = 3, opacity = 1, progress = 40, radius = 16, featured = false, tone = 'md', variant = 'a', align = Align.Left, accent = '#2b6cff', cover = '/images/cover.svg', href = '/', fontFamily = 'Inter', launch, tags = [], items = [], author, children }: Props) {
  return (
    <article style={{ opacity, borderRadius: radius, textAlign: align, fontFamily, borderColor: accent }} className={`showcase ${tone} v-${variant} ${featured ? 'featured' : ''}`}>
      <img src={cover} alt="" width={96} height={64} />
      <h2>{title}</h2>
      <p>{description}</p>
      <div className="bar"><span style={{ width: `${progress}%`, background: accent }} /></div>
      <small>{count} seats{launch ? ` / ${launch.toDateString()}` : ''}</small>
      <ul>{tags.map((tag) => <li key={tag}>{tag}</li>)}</ul>
      <ul>{items.map((item) => <li key={item.label}>{item.label} x {item.qty}</li>)}</ul>
      {author ? <small>{author.name}</small> : null}
      <a href={href}>Read more</a>
      {children}
    </article>
  );
}
