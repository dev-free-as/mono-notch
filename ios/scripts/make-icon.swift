import CoreGraphics
import ImageIO
import UniformTypeIdentifiers
import Foundation
let ctx=CGContext(data:nil,width:1024,height:1024,bitsPerComponent:8,bytesPerRow:4096,space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:CGImageAlphaInfo.noneSkipLast.rawValue)!
ctx.setFillColor(CGColor(gray:1,alpha:1));ctx.fill(CGRect(x:0,y:0,width:1024,height:1024))
ctx.setFillColor(CGColor(gray:0,alpha:1));ctx.fillEllipse(in:CGRect(x:238,y:238,width:548,height:548))
ctx.setFillColor(CGColor(gray:1,alpha:1));ctx.fillEllipse(in:CGRect(x:268,y:268,width:488,height:488))
ctx.setFillColor(CGColor(gray:0,alpha:1));ctx.fill(CGRect(x:245,y:245,width:534,height:267))
let url=URL(fileURLWithPath:CommandLine.arguments[1]) as CFURL
let dest=CGImageDestinationCreateWithURL(url,UTType.png.identifier as CFString,1,nil)!
CGImageDestinationAddImage(dest,ctx.makeImage()!,nil);assert(CGImageDestinationFinalize(dest))
