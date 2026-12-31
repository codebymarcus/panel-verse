import { emptyQuery, type LibraryQuery } from '../utils/filter'
import styles from './LibraryPage.module.scss'

type Props = { query: LibraryQuery; folder?: string; onChange(query: LibraryQuery): void }

export function LibraryControls({ query, folder, onChange }: Props) {
  return <div role="search" aria-label={folder ? 'Search ' + folder : 'Search library'} className={styles.filters}>
    <input type="search" aria-label="Search by title or series"
      placeholder={folder ? 'Search this folder…' : 'Search all comics by title or series…'}
      value={query.text} onChange={event => onChange({ ...query, text: event.target.value })} />
    <select aria-label="Reading status" value={query.status}
      onChange={event => onChange({ ...query, status: event.target.value as LibraryQuery['status'] })}>
      <option value="all">All statuses</option>
      <option value="unread">Unread</option>
      <option value="reading">Reading</option>
      <option value="finished">Finished</option>
    </select>
    <button aria-pressed={query.favorites} onClick={() => onChange({ ...query, favorites: !query.favorites })}>
      <span aria-hidden="true">★</span> Favorites
    </button>
    <button className={styles.secondary} onClick={() => onChange(emptyQuery)}>Clear filters</button>
  </div>
}
