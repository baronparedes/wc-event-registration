import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { getMemberCcfVmtInfo } from '@/lib/domain/members';

import { MemberCcfVmtBadge } from '../MemberCcfVmtBadge';

describe('getMemberCcfVmtInfo', () => {
  it('detects registration when both ccf_vmt_id and ccf_vmt_date are present', () => {
    expect(
      getMemberCcfVmtInfo({
        ccf_vmt_id: 'VMT-101',
        ccf_vmt_date: '2026-10-01',
      }),
    ).toEqual({
      isRegistered: true,
      ccfVmtId: 'VMT-101',
      ccfVmtDate: '2026-10-01',
    });
  });

  it('detects registration when only ccf_vmt_id is present (date optional)', () => {
    expect(
      getMemberCcfVmtInfo({
        'CCF VMT ID': '  VMT-202  ',
      }),
    ).toEqual({
      isRegistered: true,
      ccfVmtId: 'VMT-202',
      ccfVmtDate: null,
    });
  });

  it('returns not registered when only ccf_vmt_date is present or metadata is empty', () => {
    expect(getMemberCcfVmtInfo({ ccf_vmt_date: '2026-10-05' })).toEqual({
      isRegistered: false,
      ccfVmtId: null,
      ccfVmtDate: '2026-10-05',
    });

    expect(getMemberCcfVmtInfo({ ccf_vmt_id: '   ' })).toEqual({
      isRegistered: false,
      ccfVmtId: null,
      ccfVmtDate: null,
    });

    expect(getMemberCcfVmtInfo(undefined)).toEqual({
      isRegistered: false,
      ccfVmtId: null,
      ccfVmtDate: null,
    });
  });
});

describe('MemberCcfVmtBadge', () => {
  it('renders CCF VMT badge with ID and date tooltip when both are present', () => {
    render(
      <MemberCcfVmtBadge
        metadata={{
          ccf_vmt_id: 'VMT-001',
          ccf_vmt_date: '2026-10-01',
        }}
      />,
    );

    const badge = screen.getByText('CCF VMT');
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveAttribute('title', 'CCF VMT ID: VMT-001 · Date: 2026-10-01');
  });

  it('renders CCF VMT badge with ID-only tooltip when ccf_vmt_date is absent', () => {
    render(<MemberCcfVmtBadge metadata={{ 'ccf-vmt-id': 'VMT-002' }} />);

    const badge = screen.getByText('CCF VMT');
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveAttribute('title', 'CCF VMT ID: VMT-002');
  });

  it('renders nothing when ccf_vmt_id is missing or blank', () => {
    const { container, rerender } = render(
      <MemberCcfVmtBadge metadata={{ ccf_vmt_date: '2026-10-01' }} />,
    );
    expect(container).toBeEmptyDOMElement();

    rerender(<MemberCcfVmtBadge metadata={{ ccf_vmt_id: '   ' }} />);
    expect(container).toBeEmptyDOMElement();

    rerender(<MemberCcfVmtBadge metadata={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});
