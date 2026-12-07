import React, {useState} from 'react';
import {
  Check,
  Copy,
  Shield,
  UserCheck,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import {MemberRole, TripBundle, TripMember} from '../types/trip';
import {getTripDayNumber} from '../utils/finance';

interface MembersPanelProps {
  bundle: TripBundle;
  currentMember: TripMember | null;
  onSelectViewer: (memberId: string) => void;
  onAddMember: (input: {
    name: string;
    role: MemberRole;
    joinDate: string;
  }) => Promise<void>;
  onUpdateMember: (member: TripMember) => Promise<void>;
}

export const MembersPanel: React.FC<MembersPanelProps> = ({
  bundle,
  currentMember,
  onSelectViewer,
  onAddMember,
  onUpdateMember,
}) => {
  const isAdmin = currentMember?.role === 'admin';
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<MemberRole>('member');
  const [newJoinDate, setNewJoinDate] = useState(bundle.trip.start_date);
  const [copiedLink, setCopiedLink] = useState(false);
  const [leavingMemberId, setLeavingMemberId] = useState<string | null>(null);
  const [leaveDateInput, setLeaveDateInput] = useState(bundle.trip.end_date);

  const inviteUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?join=${bundle.trip.join_code}`
      : `?join=${bundle.trip.join_code}`;

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(
        `Join "${bundle.trip.name}" on TripSplit! Code: ${bundle.trip.join_code}\n${inviteUrl}`,
      );
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setCopiedLink(false);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    await onAddMember({
      name: newName,
      role: newRole,
      joinDate: newJoinDate,
    });
    setNewName('');
  };

  const handleConfirmLeave = async (member: TripMember) => {
    await onUpdateMember({
      ...member,
      is_active: false,
      leave_date: leaveDateInput || bundle.trip.end_date,
    });
    setLeavingMemberId(null);
  };

  const handleReactivate = async (member: TripMember) => {
    await onUpdateMember({
      ...member,
      is_active: true,
      leave_date: null,
    });
  };

  const handleToggleRole = async (member: TripMember) => {
    await onUpdateMember({
      ...member,
      role: member.role === 'admin' ? 'member' : 'admin',
    });
  };

  return (
    <div className="space-y-6">
      {/* Share Invite Link & Code */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-base font-bold text-slate-900">
            Invite Collaborators
          </h3>
          <p className="text-sm text-slate-600">
            Share code{' '}
            <span className="font-mono font-semibold text-slate-900">
              {bundle.trip.join_code}
            </span>{' '}
            or the invite link so anyone can join with their arrival date.
          </p>
        </div>
        <button
          type="button"
          onClick={handleCopyInvite}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {copiedLink ? (
            <>
              <Check className="w-4 h-4 text-emerald-400" />
              <span>Copied Invite Link</span>
            </>
          ) : (
            <>
              <Copy className="w-4 h-4" />
              <span>Copy Invite Link</span>
            </>
          )}
        </button>
      </div>

      {/* Active Viewer / Role Context */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Trip Roster & Access Roles
            </h3>
            <p className="text-sm text-slate-600">
              Switch active profile to test Admin permissions vs. Member view, or manage join/leave dates.
            </p>
          </div>
          <span className="text-xs font-medium text-slate-500 tabular-nums">
            {bundle.members.filter((m) => m.is_active).length} active ·{' '}
            {bundle.members.length} total
          </span>
        </div>

        <div className="divide-y divide-slate-100 border-t border-slate-100">
          {bundle.members.map((member) => {
            const joinDay = getTripDayNumber(
              bundle.trip.start_date,
              member.join_date,
            );
            const isViewer = currentMember?.id === member.id;
            const isMarkingLeave = leavingMemberId === member.id;

            return (
              <div key={member.id} className="py-3.5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-9 h-9 rounded-full flex items-center justify-center text-white text-sm font-bold shrink-0"
                      style={{backgroundColor: member.avatar_color}}
                    >
                      {member.name.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                        <span className="truncate">{member.name}</span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span
                          className={
                            member.role === 'admin'
                              ? 'text-indigo-700 font-semibold'
                              : 'text-slate-500 font-normal'
                          }
                        >
                          {member.role === 'admin' ? 'Trip Admin' : 'Member'}
                        </span>
                        {!member.is_active && (
                          <>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span className="text-rose-700 font-medium">
                              Left
                            </span>
                          </>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 tabular-nums">
                        Joined {member.join_date}
                        {joinDay >= 1 ? ` (Day ${joinDay})` : ''}
                        {member.leave_date ? ` · Left ${member.leave_date}` : ''}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectViewer(member.id)}
                      className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        isViewer
                          ? 'bg-indigo-700 text-white'
                          : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {isViewer ? 'Viewing as You' : 'Switch to View'}
                    </button>

                    {isAdmin && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleToggleRole(member)}
                          title={
                            member.role === 'admin'
                              ? 'Demote to Member'
                              : 'Promote to Admin'
                          }
                          className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <Shield className="w-3.5 h-3.5 text-slate-500" />
                          <span>
                            {member.role === 'admin' ? 'Make Member' : 'Make Admin'}
                          </span>
                        </button>

                        {member.is_active ? (
                          <button
                            type="button"
                            onClick={() => {
                              setLeavingMemberId(member.id);
                              setLeaveDateInput(
                                member.leave_date ?? bundle.trip.end_date,
                              );
                            }}
                            className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                          >
                            <UserMinus className="w-3.5 h-3.5" />
                            <span>Mark Left</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleReactivate(member)}
                            className="min-h-[40px] px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Re-activate</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {isMarkingLeave && isAdmin && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
                      <span className="font-semibold">
                        Leave date for {member.name}:
                      </span>
                      <input
                        type="date"
                        value={leaveDateInput}
                        min={member.join_date}
                        onChange={(e) => setLeaveDateInput(e.target.value)}
                        className="min-h-[40px] px-2.5 py-1 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setLeavingMemberId(null)}
                        className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-200/60 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleConfirmLeave(member)}
                        className="min-h-[40px] px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        Confirm Left
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Add Member Inline Form */}
        <form
          onSubmit={handleAdd}
          className="pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
        >
          <div className="sm:col-span-4">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Add Member Name
            </label>
            <input
              type="text"
              placeholder="e.g. Meera"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Join Date
            </label>
            <input
              type="date"
              value={newJoinDate}
              onChange={(e) => setNewJoinDate(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Role
            </label>
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as MemberRole)}
              disabled={!isAdmin}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 disabled:bg-slate-50"
            >
              <option value="member">Member</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div className="sm:col-span-3">
            <button
              type="submit"
              className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Add Member</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
