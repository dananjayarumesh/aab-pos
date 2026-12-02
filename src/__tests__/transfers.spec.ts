import { describe, expect, it } from 'vitest'
import { parseSerials } from '@/lib/transfers'

describe('parseSerials', () => {
  it('splits on lines and commas, trims and drops blanks', () =>
    expect(parseSerials(' A1 \n\nB2, C3 ,')).toEqual(['A1', 'B2', 'C3']))
  it('drops repeats regardless of case', () =>
    expect(parseSerials('imei1\nIMEI1\nimei2')).toEqual(['imei1', 'imei2']))
})
