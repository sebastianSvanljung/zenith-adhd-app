Pod::Spec.new do |s|
  s.name           = 'DeepFocus'
  s.version        = '1.0.0'
  s.summary        = 'Blocks the apps a person chooses during a focus session'
  s.license        = 'UNLICENSED'
  s.author         = 'Tamiro'
  s.homepage       = 'https://tamiroapp.org'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: 'https://tamiroapp.org' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
