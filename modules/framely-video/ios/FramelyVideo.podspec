Pod::Spec.new do |s|
  s.name           = 'FramelyVideo'
  s.version        = '1.0.0'
  s.summary        = 'MP4 encoder for Framely reveal videos'
  s.description    = 'Writes JPEG frames into an H.264 MP4 with AVAssetWriter.'
  s.author         = ''
  s.homepage       = 'https://framely.app'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks     = 'AVFoundation', 'CoreVideo', 'UIKit'
  s.source_files   = '**/*.{h,m,swift}'
end
