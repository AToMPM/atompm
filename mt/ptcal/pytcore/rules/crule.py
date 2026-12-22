'''This file is part of AToMPM - A Tool for Multi-Paradigm Modelling
Copyright 2011 by the AToMPM team and licensed under the LGPL
See COPYING.lesser and README.md in the root of this project for full details'''

from ..tcore.composer import Composer
from ...tconstants import TConstants as TC

class CRule(Composer):

    def __init__(self,motifContext):
        self._mtContexts = []
        self._mtContexts.append(motifContext)
        self._nestedCRules = {}
        self.cruleEnd = False
        self.packet = None

    def packet_in(self, packet):

        self.cruleEnd = False
        self._mtContexts[-1]._expired=False
        self._mtContexts[-1]._lastStep={}

        self.exception = None
        self.is_success = False
        self.packet = packet
        while not self.cruleEnd:
            result = self._step()
            self.is_success = result == TC.SUCCEEDED

        return self.packet


    def _nextRule(self) :
        mtc = self._mtContexts[-1]

        ns = mtc.nextStep()

        if 'id' in ns :

            fulltype = mtc.t['nodes'][ns['id']]['$type']

            if fulltype == mtc.metamodel+"/CRule":

                # loaded when it is reached, since a schedule can refer to itself
                if ns['id'] not in self._nestedCRules:
                    self._nestedCRules[ns['id']] = mtc.nestedCRule(ns['id'])
                return dict(ns, rule=self._nestedCRules[ns['id']])

        return ns

    def _scheduleError(self, message) :
        self.exception = 'failed to choose next rule in %s :: %s' % (self._mtContexts[-1].fname, message)
        self.cruleEnd = True

    def _step(self) :

        def runRule(r) :

            ar = r['rule']

            self.packet = ar.packet_in(self.packet)

            if ar.is_success :
                return (self.packet.deltas,TC.SUCCEEDED)
            elif not ar.is_success :
                if ar.exception :
                    return (str(ar.exception),TC.EXCEPTION)
                else :
                    return (None,TC.FAILED)

        try :
            nr = self._nextRule()
        except Exception as e :
            self._scheduleError(e)
            return

        # the last step has no links: the schedule ends with the result of that step
        if nr.__class__ != {}.__class__ :
            self.cruleEnd = True
            return nr

        elif 'trafoResult' in nr:
            self.cruleEnd = True
            return nr['trafoResult']

        elif '$err' in nr :
            self._scheduleError(nr['$err'])
            return

        else :
            (res,ai) = runRule(nr)

            self._mtContexts[-1].setLastStepApplicationInfo(ai)

            if ai == TC.FAILED :
                pass
                #self._aswPrintReq(TC.RULE_FAILURE_MSG+" ("+self._mtContexts[-1]._lastStep['alias']+":"+self._mtContexts[-1]._lastStep['name']+")")
            elif ai == TC.EXCEPTION :
                # An exception ends the whole schedule, and is passed on to the enclosing rule
                self.exception = res
                self.cruleEnd = True
            else :
                return True
                #self._mtContexts[-1].setLastStepFeedbackReceived()
