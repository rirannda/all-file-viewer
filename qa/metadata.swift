import Foundation
import UniformTypeIdentifiers

var result = [String: String]()
for name in try FileManager.default.contentsOfDirectory(atPath: CommandLine.arguments[1]) where name.hasPrefix("check.") {
    let ext = (name as NSString).pathExtension
    result[ext] = UTType(filenameExtension: ext)?.preferredMIMEType ?? ""
}
print(String(decoding: try JSONEncoder().encode(result), as: UTF8.self))
