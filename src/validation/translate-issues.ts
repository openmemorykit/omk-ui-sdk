import type { ValueOf } from '@openmemorykit/core/shared'
import type * as v from 'valibot'
import { ContractErrorCode, ContractVersion, MAX_REPORTED_ERRORS, type ContractError } from '../contract'
import { createPathCollector, joinPath, WILDCARD_STEP, type PathStep } from './field-paths'
import { contractError } from './payload-limits'

export const ValibotIssueType = { StrictObject: 'strict_object' } as const
export type ValibotIssueType = ValueOf<typeof ValibotIssueType>

export const ValibotExpectation = { Never: 'never' } as const
export type ValibotExpectation = ValueOf<typeof ValibotExpectation>

export interface TranslatedIssues {
  readonly errors: readonly ContractError[]
  readonly unknownFields: readonly string[]
}

type Issue = v.BaseIssue<unknown>

const CONTRACT_CODES: ReadonlySet<string> = new Set(Object.values(ContractErrorCode))
const ACCEPTED_VERSIONS = Object.values(ContractVersion).join(',')

function isUnknownKey(issue: Issue): boolean {
  return issue.type === ValibotIssueType.StrictObject && issue.expected === ValibotExpectation.Never
}

function codeOf(issue: Issue): ContractErrorCode {
  if (issue.input === undefined) return ContractErrorCode.Missing
  return CONTRACT_CODES.has(issue.message) ? (issue.message as ContractErrorCode) : ContractErrorCode.WrongType
}

function stepsOf(issue: Issue): readonly PathStep[] {
  return (issue.path ?? []).map((item) => item.key as PathStep)
}

function wildcardStepsOf(issue: Issue): readonly PathStep[] {
  return stepsOf(issue).map((step) => (typeof step === 'number' ? WILDCARD_STEP : step))
}

function errorOf(issue: Issue): ContractError {
  const code = codeOf(issue)
  const path = joinPath(stepsOf(issue))
  return code === ContractErrorCode.UnsupportedVersion ? contractError(code, path, ACCEPTED_VERSIONS) : contractError(code, path)
}

export function strictKeyErrors(issues: readonly v.BaseIssue<unknown>[]): readonly ContractError[] {
  return issues
    .filter(isUnknownKey)
    .slice(0, MAX_REPORTED_ERRORS)
    .map((issue) => contractError(ContractErrorCode.WrongType, joinPath(stepsOf(issue))))
}

export function translateIssues(issues: readonly v.BaseIssue<unknown>[]): TranslatedIssues {
  const errors: ContractError[] = []
  const errorPaths = new Set<string>()
  const unknownFields = createPathCollector(MAX_REPORTED_ERRORS)
  for (const issue of issues) {
    if (isUnknownKey(issue)) unknownFields.add(joinPath(wildcardStepsOf(issue)))
    else if (errors.length < MAX_REPORTED_ERRORS) {
      const error = errorOf(issue)
      if (!errorPaths.has(error.path)) errors.push(error)
      errorPaths.add(error.path)
    }
  }
  return { errors, unknownFields: unknownFields.paths() }
}
