import { useState } from 'react'
import { SubTabs } from '../components/SubTabs'
import { Body } from './Body'
import { History } from './History'

type Sub = 'body' | 'history'

const SUBS: [Sub, string][] = [
  ['body', 'Cơ thể'],
  ['history', 'Lịch sử'],
]

export function Profile({ onOpenDay }: { onOpenDay: (date: string) => void }) {
  const [sub, setSub] = useState<Sub>('body')

  return (
    <>
      <div className="screen" style={{ paddingBottom: 0 }}>
        <SubTabs tabs={SUBS} active={sub} onSelect={setSub} label="Mục trong Profile" />
      </div>
      {sub === 'body' && <Body />}
      {sub === 'history' && <History onOpenDay={onOpenDay} />}
    </>
  )
}
