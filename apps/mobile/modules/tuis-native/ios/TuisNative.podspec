Pod::Spec.new do |s|
  s.name           = 'TuisNative'
  s.version        = '1.0.0'
  s.summary        = 'Text recognition and the quick action of the Tuis app'
  s.description    = 'Text recognition and the quick action of the Tuis app'
  s.license        = 'AGPL-3.0-only'
  s.author         = 'Luke Boyle'
  s.homepage       = 'https://github.com/heuwels/tuis'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: 'https://github.com/heuwels/tuis.git' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = '**/*.{h,m,swift}'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES'
  }
end
