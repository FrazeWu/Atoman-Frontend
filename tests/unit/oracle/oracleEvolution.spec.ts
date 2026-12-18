import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  clearEvolutionCache,
  evolutionBucket,
  isSingleHanzi,
  loadCharacterEvolution,
  resolveEvolutionCandidates,
  specimenSourceText,
} from '@/utils/oracleEvolution'

describe('oracleEvolution', () => {
  beforeEach(() => {
    clearEvolutionCache()
  })

  it('computes 256-shard bucket hex deterministically', () => {
    // '目' is U+76EE -> last byte 0xEE
    expect(evolutionBucket('目')).toBe('ee')
    // '日' is U+65E5 -> last byte 0xE5
    expect(evolutionBucket('日')).toBe('e5')
    // Surrogate-pair CJK Ext-B char U+20000 -> 0x00
    expect(evolutionBucket('\u{20000}')).toBe('00')
  })

  it('identifies single Hanzi characters across BMP and extensions', () => {
    expect(isSingleHanzi('目')).toBe(true)
    expect(isSingleHanzi('㐁')).toBe(true)
    expect(isSingleHanzi('目日')).toBe(false)
    expect(isSingleHanzi('o:47ioadp9wd')).toBe(false)
    expect(isSingleHanzi('')).toBe(false)
  })

  it('extracts unique single Hanzi candidates and omits undeciphered entries', () => {
    expect(
      resolveEvolutionCandidates({
        display: '目',
        references: ['目', '臣', '双字'],
        status: 'editorial_reference',
      }),
    ).toEqual(['目', '臣'])

    expect(
      resolveEvolutionCandidates({
        display: 'U1',
        references: ['未'],
        status: 'dataset_undeciphered',
      }),
    ).toEqual([])

    expect(
      resolveEvolutionCandidates({
        display: '目',
        references: ['目'],
        status: 'no_reference',
      }),
    ).toEqual([])
  })

  it('caches successful shard fetches and evicts failed requests for retry', async () => {
    const samplePayload = {
      目: {
        bronze: [{ v: '0 0 400 400', d: 'M0 0L10 10', p: '西周早期', src: '目爵' }],
      },
    }
    const failingFetcher = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce(new Response(JSON.stringify(samplePayload), { status: 200 }))

    await expect(loadCharacterEvolution('目', failingFetcher)).rejects.toThrow('network down')
    const first = await loadCharacterEvolution('目', failingFetcher)
    const second = await loadCharacterEvolution('目', failingFetcher)

    expect(first?.bronze?.[0]?.src).toBe('目爵')
    expect(second).toEqual(first)
    expect(failingFetcher).toHaveBeenCalledTimes(2)
  })

  it('formats provenance strings cleanly', () => {
    expect(
      specimenSourceText({ v: '0 0 400 400', d: 'M0 0', p: '西周早期', src: '目爵 集成7494' }),
    ).toBe('西周早期 · 目爵 集成7494')
    expect(specimenSourceText({ v: '0 0 400 400', d: 'M0 0', src: '說文‧目部' })).toBe('說文‧目部')
  })
})
