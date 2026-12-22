'''This file is part of AToMPM - A Tool for Multi-Paradigm Modelling
Copyright 2011 by the AToMPM team and licensed under the LGPL
See COPYING.lesser and README.md in the root of this project for full details'''

from ..util.infinity import INFINITY
from .arule import ARule
from ..tcore.rollbacker import Rollbacker
from ..tcore.resolver import Resolver


class XRule(ARule):
    '''
        Applies the transformation on one match with roll-back capability.
    '''
    def __init__(self, LHS, RHS, max_iterations=INFINITY, sendAndApplyDeltaFunc=None):
        '''
            Applies the transformation on one match with roll-back capability.
            @param LHS: The pre-condition pattern (LHS + NACs).
            @param RHS: The post-condition pattern (RHS).
            @param max_iterations: The maximum number of times to apply the transformation.
            @param sendAndApplyDeltaFunc: Called with the changes, each time the rule is applied.
        '''
        # external_matches_only=True because further matches of this rule are only processed after a roll-back
        super(XRule, self).__init__(LHS, RHS, sendAndApplyDeltaFunc)
        self.M.max = max_iterations
        self.I.max_iterations = max_iterations
        self.B = Rollbacker(condition=LHS, max_iterations=max_iterations)

    def packet_in(self, packet):
        self.exception = None
        self.is_success = False
        # Checkpoint the original packet
        self.B.packet_in(packet)
        if not self.B.is_success:
            self.exception = self.B.exception
            return packet
        # Match
        packet = self.M.packet_in(packet)
        if not self.M.is_success:
            packet = self.B.restore(packet)
            if self.M.exception:
                self.exception = self.M.exception
            elif self.B.exception:
                self.exception = self.B.exception
            return packet
        # Choose one match
        packet = self.I.packet_in(packet)
        if not self.I.is_success:
            packet = self.B.restore(packet)
            if self.I.exception:
                self.exception = self.I.exception
            elif self.B.exception:
                self.exception = self.B.exception
            return packet
        # Rewrite
        packet = self.W.packet_in(packet)
        if not self.W.is_success:
            packet = self.B.restore(packet)
            if self.W.exception:
                self.exception = self.W.exception
            elif self.B.exception:
                self.exception = self.B.exception
            return packet
        self.is_success = True
        return packet

    def next_in(self, packet):
        '''
            Undoes the last application of the rule, then applies it on a match that was not tried yet.
            Without such a match the rule fails, and the packet stays as it was before the rule.
        '''
        self.exception = None
        self.is_success = False
        if not self.B.checkpoints:
            return packet
        condition = self.M.condition.get_id()
        untried = packet.match_sets.get(condition)
        packet = self.B.restore(packet)
        if untried is None:
            return packet
        # Checkpoint again, for the next roll-back
        self.B.packet_in(packet)
        if not self.B.is_success:
            self.exception = self.B.exception
            return packet
        # Choose the next match
        packet.match_sets[condition] = untried
        packet = self.I.next_in(packet)
        if not self.I.is_success:
            packet = self.B.restore(packet)
            self.exception = self.I.exception
            return packet
        # Rewrite
        packet = self.W.packet_in(packet)
        if not self.W.is_success:
            packet = self.B.restore(packet)
            self.exception = self.W.exception
            return packet
        # Output success packet
        self.is_success = True
        return packet


class XRule_r(XRule):
    '''
        Applies the transformation on one match with roll-back capability.
    '''
    def __init__(self, LHS, RHS, max_iterations=INFINITY, external_matches_only=False, custom_resolution=lambda packet: False,
                 sendAndApplyDeltaFunc=None):
        '''
            Applies the transformation on one match with roll-back capability.
            @param LHS: The pre-condition pattern (LHS + NACs).
            @param RHS: The post-condition pattern (RHS).
            @param max_iterations: The maximum number of times to apply the transformation.
            @param external_matches_only: Resolve conflicts ignoring the matches found in this ARule.
            @param custom_resolution: Override the default resolution function.
            @param sendAndApplyDeltaFunc: Called with the changes, each time the rule is applied.
        '''
        super(XRule_r, self).__init__(LHS, RHS, max_iterations, sendAndApplyDeltaFunc)
        self.R = Resolver(external_matches_only=external_matches_only,
                          custom_resolution=custom_resolution)

    def packet_in(self, packet):
        return self._resolve(super(XRule_r, self).packet_in(packet))

    def next_in(self, packet):
        return self._resolve(super(XRule_r, self).next_in(packet))

    def _resolve(self, packet):
        '''
            Resolves any conflicts after the rule was applied, or undoes the rule.
        '''
        if self.is_success:
            packet = self.R.packet_in(packet)
            if not self.R.is_success:
                packet = self.B.restore(packet)
                self.exception = self.R.exception
                self.is_success = False
        return packet
